package com.motivance.feature.exercise

import android.content.Context
import android.content.res.Configuration
import android.content.res.Resources
import android.media.AudioManager
import android.media.ToneGenerator
import com.motivance.R
import com.motivance.assessment.RepOutcome
import com.motivance.domain.BodySide
import com.motivance.domain.RepFeedback
import com.motivance.domain.TrackingQuality
import java.util.Locale
import kotlin.random.Random

/** The words for one repetition result (issue #96). Praise rotates, and the line just spoken is never picked again next. */
class RepCueScript(private val counted:List<String>,private val missed:Map<RepFeedback,String>,private val random:Random=Random.Default) {
    private var last:String?=null
    fun lineFor(outcome:RepOutcome):String {
        val line=when(outcome) {
            is RepOutcome.Counted -> counted.filter {it!=last}.ifEmpty {counted}.random(random)
            is RepOutcome.Missed -> missed[outcome.reason] ?: missed.getValue(RepFeedback.INCOMPLETE_RANGE)
        }
        last=line
        return line
    }
}

/**
 * The voice to use: the voice-over language (#177) when the phone can speak it, else English, as the owner chose for #96. The
 * language is the patient's choice, or the app's language until they choose ([VoiceLanguage.resolve]).
 */
object CueVoice {
    /** [voice] is the speaking locale; [text] is the language of the phrases to load ("en" or "fil"). */
    data class Choice(val voice:Locale,val text:String)
    private val filipino=listOf(Locale.forLanguageTag("fil-PH"),Locale.forLanguageTag("tl-PH"))
    fun choose(language:String,speaks:(Locale)->Boolean):Choice? {
        if(language=="fil") filipino.firstOrNull(speaks)?.let {return Choice(it,"fil")}
        return Locale.US.takeIf(speaks)?.let {Choice(it,"en")}
    }
    /** Whether the phone can speak Tagalog; settings say so when it cannot. */
    fun speaksTagalog(speaks:(Locale)->Boolean)=filipino.any(speaks)
}

/**
 * Speaks each result with the recorded voice ([VoiceOver]). A line it has no recording for, on a phone with no usable voice, gets a
 * short tone instead, so a result is never silent while the voice is on. A new result interrupts the previous phrase rather than
 * queueing behind it.
 */
internal class RepCuePlayer(context:Context,private val language:String,private val voice:VoiceOver) {
    private val app=context.applicationContext
    private val words=wordsIn(language)
    private val script=RepCueScript(words.getStringArray(R.array.cue_counted).toList(),mapOf(
        RepFeedback.INCOMPLETE_RANGE to words.getString(R.string.cue_missed_range),
        RepFeedback.TOO_FAST to words.getString(R.string.cue_missed_fast),
        RepFeedback.TIMED_OUT to words.getString(R.string.cue_missed_slow)))
    private val setLines=setLinesFrom(words)
    private val englishLines=if(language=="en") setLines else setLinesFrom(wordsIn("en"))
    private val guidance=SPOKEN_GUIDANCE.associateWith {words.getString(it.label())}
    private var tone:ToneGenerator?=null

    private fun wordsIn(language:String)=app.createConfigurationContext(Configuration(app.resources.configuration).apply {setLocale(Locale.forLanguageTag(language))}).resources
    private fun setLinesFrom(words:Resources)=SetCueLines(words.getString(R.string.cue_target_keep_going),words.getString(R.string.cue_side_done),words.getString(R.string.cue_go),
        words.getString(R.string.cue_set_complete),mapOf(BodySide.LEFT to words.getString(R.string.left_side),BodySide.RIGHT to words.getString(R.string.right_side)))
    private fun beep(kind:Int) {runCatching {(tone ?: ToneGenerator(AudioManager.STREAM_MUSIC,70).also {tone=it}).startTone(kind,180)}}

    /** Says a positioning problem as it is shown on screen (#177), after whatever is playing. Without a voice the screen is enough. */
    fun guide(quality:TrackingQuality) {
        val line=SpokenLine(guidance[quality] ?: return,language)
        if(voice.canSay(line)) voice.say(line,false)
    }

    /**
     * Speaks a set announcement after whatever is already playing, so it never cuts off the last repetition's result.
     * [finished] runs once a next-side announcement is over; without a voice there is nothing to wait for.
     */
    fun announce(cue:SetCue,exerciseName:String,finished:()->Unit) {
        val after=if(cue is SetCue.SideDone) finished else ({})
        val line=SpokenLine(setLines.lineFor(cue,exerciseName),language,englishLines.lineFor(cue,exerciseName),after)
        if(voice.canSay(line)) voice.say(line,false)
        else {
            beep(when(cue) {is SetCue.Count -> ToneGenerator.TONE_PROP_BEEP; SetCue.Go -> ToneGenerator.TONE_PROP_ACK; else -> ToneGenerator.TONE_PROP_BEEP2})
            after()
        }
    }

    fun play(outcome:RepOutcome) {
        val line=SpokenLine(script.lineFor(outcome),language)
        if(voice.canSay(line)) voice.say(line,true)
        else beep(if(outcome is RepOutcome.Counted) ToneGenerator.TONE_PROP_ACK else ToneGenerator.TONE_PROP_NACK)
    }

    fun release() {voice.stop(); tone?.release(); tone=null}
}
