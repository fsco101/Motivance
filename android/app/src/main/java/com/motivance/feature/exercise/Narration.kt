package com.motivance.feature.exercise

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import com.motivance.R
import com.motivance.designsystem.ActionButton
import com.motivance.designsystem.ClinicalCard
import com.motivance.domain.TrackingQuality
import com.motivance.domain.VoiceLanguage

/** Problems a patient can fix by moving. Brief states while tracking settles, and ready or paused, are not spoken. */
internal val SPOKEN_GUIDANCE=listOf(TrackingQuality.NO_PERSON,TrackingQuality.MULTIPLE_PEOPLE,TrackingQuality.LOW_CONFIDENCE,
    TrackingQuality.OUT_OF_FRAME,TrackingQuality.DEGENERATE,TrackingQuality.TRUNK_LEAN)

/**
 * When to speak positioning guidance (#177; GuidanceGate in web/src/features/exercise/coach/cues.ts): once a problem has lasted
 * [settleMs], once each time it happens, and never the same problem again within [repeatMs], so flickering tracking does not chatter.
 */
class GuidanceGate(private val settleMs:Long=1500,private val repeatMs:Long=10_000) {
    private var current:TrackingQuality?=null
    private var since=0L
    private var said=false
    private val last=mutableMapOf<TrackingQuality,Long>()

    fun update(quality:TrackingQuality,now:Long):TrackingQuality? {
        if(quality !in SPOKEN_GUIDANCE) {current=null; return null}
        if(quality!=current) {current=quality; since=now; said=false; return null}
        if(said || now-since<settleMs) return null
        last[quality]?.let {if(now-it<repeatMs) return null}
        said=true; last[quality]=now
        return quality
    }
}

/**
 * An exercise's instructions in both languages. The phone caches them together (PrescriptionCache) so they are there offline
 * after a language change; this reads them apart, so the voice-over reads the ones in its own language (#177).
 */
data class ExerciseInstructions(val english:String,val tagalog:String) {
    /** In [language] when written in it, else the other one, so a one-language exercise is still read. */
    fun forReading(language:String)=(if(language=="fil") tagalog.ifBlank {english} else english.ifBlank {tagalog}).trim()
    companion object {
        private val BOTH=Regex("^English:\\n(.*)\\n\\nFilipino:\\n(.*)$",RegexOption.DOT_MATCHES_ALL)
        fun of(cached:String):ExerciseInstructions=BOTH.find(cached)?.let {ExerciseInstructions(it.groupValues[1].trim(),it.groupValues[2].trim())}
            ?: ExerciseInstructions(cached.trim(),"")
    }
}

/** Reads instructions aloud with the phone's voice in the voice-over language, or English when the phone has no Tagalog voice. */
internal class InstructionNarrator(context:Context,language:String) {
    private val main=Handler(Looper.getMainLooper())
    private var speech:TextToSpeech?=null
    private var choice:CueVoice.Choice?=null
    private var released=false
    /** Whether the phone has a voice to read with. */
    var ready by mutableStateOf(false); private set
    var reading by mutableStateOf(false); private set

    init {
        speech=TextToSpeech(context.applicationContext) {status ->
            val engine=speech
            if(released || status!=TextToSpeech.SUCCESS || engine==null) return@TextToSpeech
            val found=CueVoice.choose(language) {engine.isLanguageAvailable(it)>=TextToSpeech.LANG_AVAILABLE} ?: return@TextToSpeech
            if(engine.setLanguage(found.voice)<TextToSpeech.LANG_AVAILABLE) return@TextToSpeech
            engine.setOnUtteranceProgressListener(object:UtteranceProgressListener() {
                override fun onStart(id:String?) {}
                override fun onDone(id:String?) {main.post {reading=false}}
                override fun onStop(id:String?,interrupted:Boolean) {onDone(id)}
                @Deprecated("Replaced by onError(String, Int)") override fun onError(id:String?) {onDone(id)}
                override fun onError(id:String?,errorCode:Int) {onDone(id)}
            })
            choice=found; ready=true
        }
    }

    fun read(instructions:ExerciseInstructions) {
        val found=choice ?: return
        val line=instructions.forReading(found.text).ifBlank {return}
        speech?.speak(line,TextToSpeech.QUEUE_FLUSH,null,"instructions")
        reading=true
    }
    fun stop() {speech?.stop(); reading=false}
    fun release() {released=true; speech?.stop(); speech?.shutdown(); speech=null}
}

/** Whether this phone has a Tagalog voice: null while the speech engine starts. */
@Composable internal fun rememberTagalogVoice():Boolean? {
    val context=LocalContext.current
    var found by remember {mutableStateOf<Boolean?>(null)}
    DisposableEffect(Unit) {
        var engine:TextToSpeech?=null
        engine=TextToSpeech(context.applicationContext) {status ->
            val ready=engine
            found=status==TextToSpeech.SUCCESS && ready!=null && CueVoice.speaksTagalog {ready.isLanguageAvailable(it)>=TextToSpeech.LANG_AVAILABLE}
        }
        onDispose {engine?.shutdown(); engine=null}
    }
    return found
}

/** Opens the phone's offer to download a voice, or its speech settings where there is none. */
internal fun installVoice(context:Context) {
    try {context.startActivity(Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))}
    catch(_:ActivityNotFoundException) {runCatching {context.startActivity(Intent("com.android.settings.TTS_SETTINGS").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))}}
}

/**
 * The voice-over language in Profile (#177). [tagalogVoice] is false when the phone has no Tagalog voice, and then, with Tagalog
 * chosen, the card says the voice speaks English until one is installed, and offers to get one.
 */
@Composable fun VoiceLanguageCard(current:VoiceLanguage,tagalogVoice:Boolean?,choose:(VoiceLanguage)->Unit,getVoice:()->Unit) {
    ClinicalCard(Modifier.testTag("voice_language")) {
        Text(stringResource(R.string.voice_language_title),style=MaterialTheme.typography.titleLarge,modifier=Modifier.semantics {heading()})
        Text(stringResource(R.string.voice_language_detail),style=MaterialTheme.typography.bodyMedium,color=MaterialTheme.colorScheme.onSurfaceVariant)
        Column(Modifier.selectableGroup()) {
            listOf(VoiceLanguage.ENGLISH to R.string.voice_language_english,VoiceLanguage.TAGALOG to R.string.voice_language_tagalog).forEach {(language,label) ->
                Row(Modifier.fillMaxWidth().heightIn(min=56.dp).selectable(current==language,role=Role.RadioButton) {choose(language)},
                    verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)) {
                    RadioButton(current==language,null)
                    Text(stringResource(label),style=MaterialTheme.typography.titleSmall,modifier=Modifier.weight(1f))
                }
            }
        }
        if(current==VoiceLanguage.TAGALOG && tagalogVoice==false) {
            Text(stringResource(R.string.voice_language_no_tagalog),style=MaterialTheme.typography.bodyMedium,
                modifier=Modifier.semantics {liveRegion=LiveRegionMode.Polite})
            ActionButton(R.string.voice_language_get_voice,getVoice,outlined=true)
        }
    }
}

/** An exercise's instructions before the camera, with Listen to hear them in the voice-over language (#177). */
@Composable fun InstructionsCard(text:String,canListen:Boolean,reading:Boolean,listen:()->Unit,stop:()->Unit) {
    ClinicalCard(Modifier.testTag("instructions")) {
        Text(stringResource(R.string.instructions_title),style=MaterialTheme.typography.titleLarge,modifier=Modifier.semantics {heading()})
        Text(text,style=MaterialTheme.typography.bodyLarge)
        // Hidden where the phone has no voice at all: the words are on screen.
        if(canListen) ActionButton(if(reading) R.string.instructions_stop else R.string.instructions_listen,if(reading) stop else listen,outlined=true)
    }
}
