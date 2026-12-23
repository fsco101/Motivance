package com.motivance.feature.exercise

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger
import org.json.JSONObject

/**
 * The recorded pieces of the voice-over (assets/voice/voice.json, the same as the web's; scripts/check_voice.py): the exact text in
 * the app, and the file that says it, by language.
 */
class VoiceClips(private val index:Map<String,Map<String,String>>) {
    /**
     * The pieces that make up exactly this text, longest first, or null (joinClips on the web). "Good effort today: 8 of 10." is three
     * pieces. Text that is not covered to the last letter, such as a therapist's own exercise, is never partly spoken.
     */
    fun join(text:String,language:String):List<String>? = join(text.trim().replace(SPACES," "),index[language].orEmpty())
    private fun join(text:String,known:Map<String,String>):List<String>? {
        if(text.isEmpty()) return emptyList()
        var end=text.length
        while(end>0) {
            known[text.substring(0,end)]?.let {file -> join(text.substring(end).trimStart(),known)?.let {return listOf(file)+it}}
            end=text.lastIndexOf(' ',end-1)
        }
        return null
    }
    companion object {
        private val SPACES=Regex("\\s+")
        fun read(json:String):VoiceClips {
            val all=JSONObject(json)
            return VoiceClips(all.keys().asSequence().associateWith {language ->
                val pieces=all.getJSONObject(language)
                pieces.keys().asSequence().associateWith(pieces::getString)
            })
        }
    }
}

/** One line to say. [english] is the same line for a phone that can only speak English. [finished] runs once it is over or cut off. */
class SpokenLine(val text:String,val language:String,val english:String?=null,val finished:()->Unit={})

/** Plays recorded files in order. Calls `ended` after the last, or `failed` when they cannot be played; neither after [stop]. */
interface ClipOutput {
    fun play(files:List<String>,ended:()->Unit,failed:()->Unit)
    fun stop()
}
/** The phone's own text-to-speech. */
interface PhoneVoice {
    fun speaks(language:String):Boolean
    fun speak(text:String,language:String,ended:()->Unit)
    fun stop()
}

/**
 * Says lines one at a time (ClipSpeaker on the web): from the recorded clips when they cover the line, else with the phone's voice.
 * A line that interrupts cuts off and drops everything before it, so quick repetitions never pile up.
 */
class VoiceQueue(private val clips:VoiceClips,private val output:ClipOutput,private val phone:PhoneVoice) {
    private val waiting=ArrayDeque<SpokenLine>()
    private var playing:SpokenLine?=null

    private fun byPhone(line:SpokenLine):Pair<String,String>? = when {
        line.text.isBlank() -> null
        phone.speaks(line.language) -> line.text to line.language
        !line.english.isNullOrBlank() && phone.speaks("en") -> line.english to "en"
        else -> null
    }
    /** Whether the line can be heard at all. */
    fun canSay(line:SpokenLine)=line.text.isNotBlank() && (clips.join(line.text,line.language)!=null || byPhone(line)!=null)

    fun say(line:SpokenLine,interrupt:Boolean) {
        if(interrupt) stop()
        waiting.addLast(line)
        next()
    }
    fun stop() {
        val dropped=listOfNotNull(playing)+waiting
        playing=null; waiting.clear()
        output.stop(); phone.stop()
        dropped.forEach {it.finished()}
    }
    private fun next() {
        if(playing!=null) return
        val line=waiting.removeFirstOrNull() ?: return
        playing=line
        val over={if(playing===line) {playing=null; line.finished(); next()}}
        val withPhone={
            if(playing===line) {
                val said=byPhone(line)
                if(said==null) over() else phone.speak(said.first,said.second,over)
            }
        }
        val files=clips.join(line.text,line.language)
        if(files.isNullOrEmpty()) withPhone() else output.play(files,over,withPhone)
    }
}

/**
 * The voice-over of one screen: the recorded voice, with the phone's own behind it for text that has no recording. At media volume.
 * Call it on the main thread. Files are opened on a thread of their own, off the camera and counting path.
 */
internal class VoiceOver(context:Context) {
    private val app=context.applicationContext
    private val main=Handler(Looper.getMainLooper())
    private val sound=AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()
    private var released=false
    /** Changes once the phone's own voice has started, so a screen asks [canSay] again. */
    var phoneReady by mutableStateOf(false); private set

    private val output=object:ClipOutput {
        private val worker=Executors.newSingleThreadExecutor()
        private val turn=AtomicInteger()
        // Only touched on the worker.
        private var players=emptyList<MediaPlayer>()

        override fun play(files:List<String>,ended:()->Unit,failed:()->Unit) {
            val mine=turn.incrementAndGet()
            fun ifCurrent(run:()->Unit)=main.post {if(turn.get()==mine && !released) run()}
            worker.execute {
                clear()
                if(turn.get()!=mine) return@execute
                try {
                    files.forEach {file ->
                        val player=MediaPlayer()
                        players=players+player
                        player.setAudioAttributes(sound)
                        app.assets.openFd("$FOLDER/$file").use(player::setDataSource)
                        player.setOnErrorListener {_,_,_ -> ifCurrent(failed); true}
                        player.prepare()
                    }
                    // Each starts the moment the one before it ends.
                    players.zipWithNext().forEach {(one,following) -> one.setNextMediaPlayer(following)}
                    players.last().setOnCompletionListener {ifCurrent(ended)}
                    if(turn.get()==mine) players.first().start()
                } catch(_:Exception) {clear(); ifCurrent(failed)}
            }
        }
        private fun clear() {players.forEach(MediaPlayer::release); players=emptyList()}
        override fun stop() {turn.incrementAndGet(); if(!worker.isShutdown) worker.execute(::clear)}
        fun release() {stop(); worker.shutdown()}
    }

    private val phone=object:PhoneVoice {
        private var engine:TextToSpeech?=null
        private var voices=emptyMap<String,Locale>()
        private var ended:Pair<String,()->Unit>?=null
        private var count=0

        fun start() {
            // With no speech engine installed, Android reports the failure before the constructor returns.
            engine=TextToSpeech(app) {status -> main.post {ready(status)}}
        }
        private fun ready(status:Int) {
            val speech=engine
            if(released || status!=TextToSpeech.SUCCESS || speech==null) return
            voices=listOf("en","fil").mapNotNull {language ->
                CueVoice.choose(language) {speech.isLanguageAvailable(it)>=TextToSpeech.LANG_AVAILABLE}?.takeIf {it.text==language}?.let {language to it.voice}
            }.toMap()
            speech.setAudioAttributes(sound)
            speech.setOnUtteranceProgressListener(object:UtteranceProgressListener() {
                override fun onStart(id:String?) {}
                override fun onDone(id:String?) {main.post {ended?.takeIf {it.first==id}?.let {ended=null; it.second()}}}
                override fun onStop(id:String?,interrupted:Boolean) {onDone(id)}
                @Deprecated("Replaced by onError(String, Int)") override fun onError(id:String?) {onDone(id)}
                override fun onError(id:String?,errorCode:Int) {onDone(id)}
            })
            phoneReady=true
        }
        override fun speaks(language:String)=voices.containsKey(language)
        override fun speak(text:String,language:String,ended:()->Unit) {
            val id="line-${++count}"
            this.ended=id to ended
            val speech=engine
            speech?.language=voices.getValue(language)
            if(speech?.speak(text,TextToSpeech.QUEUE_FLUSH,null,id)!=TextToSpeech.SUCCESS) {this.ended=null; main.post(ended)}
        }
        override fun stop() {ended=null; engine?.stop()}
        fun release() {stop(); engine?.shutdown(); engine=null}
    }
    private val queue=VoiceQueue(clips(app),output,phone)
    init {phone.start()}

    fun canSay(line:SpokenLine)=!released && queue.canSay(line)
    fun say(line:SpokenLine,interrupt:Boolean) {if(!released) queue.say(line,interrupt)}
    fun stop() {if(!released) queue.stop()}
    fun release() {if(!released) {queue.stop(); released=true; output.release(); phone.release()}}

    private companion object {
        const val FOLDER="voice"
        private var known:VoiceClips?=null
        /** A phone whose copy cannot be read still has its own voice. */
        fun clips(app:Context)=known ?: runCatching {VoiceClips.read(app.assets.open("$FOLDER/voice.json").bufferedReader().use {it.readText()})}
            .getOrElse {VoiceClips(emptyMap())}.also {known=it}
    }
}
