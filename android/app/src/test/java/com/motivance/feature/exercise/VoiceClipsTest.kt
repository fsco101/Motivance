package com.motivance.feature.exercise

import org.junit.Assert.*
import org.junit.Test

/** The recorded voice (#177), the same cases as the web's clips.test.ts. */
class VoiceClipsTest {
    private val clips=VoiceClips.read("""{"en":{"Great!":"great","Try again, a little slower.":"slower","Good effort today:":"effort","8":"n8","of 10.":"of10","of 1":"trap",
        "That was today’s last exercise.":"last","Left side done.":"left","Next: Right side, Elbow flexion.":"next","Bend your elbow.":"bend","Stop if it hurts.":"stop"},
        "fil":{"Subukan ulit, mas mabagal nang kaunti.":"mabagal"}}""")
    private class Output:ClipOutput {
        val played=mutableListOf<List<String>>()
        var broken=false
        private var ended:(()->Unit)?=null
        override fun play(files:List<String>,ended:()->Unit,failed:()->Unit) {if(broken) failed() else {played+=files; this.ended=ended}}
        override fun stop() {ended=null}
        fun end() {val done=ended; ended=null; done?.invoke()}
    }
    private class Phone(private vararg val languages:String):PhoneVoice {
        val spoken=mutableListOf<Pair<String,String>>()
        private var ended:(()->Unit)?=null
        override fun speaks(language:String)=language in languages
        override fun speak(text:String,language:String,ended:()->Unit) {spoken+=language to text; this.ended=ended}
        override fun stop() {ended=null}
        fun end() {val done=ended; ended=null; done?.invoke()}
    }
    private val output=Output()
    private fun queue(phone:Phone)=VoiceQueue(clips,output,phone)
    private val slower=SpokenLine("Try again, a little slower.","en")

    @Test fun aLineIsCoveredExactlyOrNotAtAll() {
        assertEquals(listOf("great"),clips.join("Great!","en"))
        assertEquals(listOf("effort","n8","of10","last"),clips.join("Good effort today: 8 of 10. That was today’s last exercise.","en"))
        assertNull(clips.join("Good effort today: 8 of 12.","en"))
        assertNull(clips.join("Left side done. Next: Right side, My own exercise.","en"))
        assertNull(clips.join("Great! great","en"))
        assertNull(clips.join("Great!","fil"))
        assertEquals(listOf("bend","stop"),clips.join(" Bend your elbow.\nStop if it hurts.  ","en"))
    }

    @Test fun aRecordedLineNeedsNoPhoneVoiceEvenInTagalog() {
        val phone=Phone("en")
        queue(phone).say(SpokenLine("Subukan ulit, mas mabagal nang kaunti.","fil"),true)
        assertEquals(listOf(listOf("mabagal")),output.played); assertTrue(phone.spoken.isEmpty())
    }

    @Test fun aTherapistsOwnExerciseIsLeftToThePhoneAfterWhatIsPlaying() {
        val phone=Phone("en"); val voice=queue(phone); var announced=0
        voice.say(slower,true)
        voice.say(SpokenLine("Next: My own exercise.","en") {announced++},false)
        assertTrue(phone.spoken.isEmpty())
        output.end()
        assertEquals(listOf("en" to "Next: My own exercise."),phone.spoken); assertEquals(0,announced)
        phone.end()
        assertEquals(1,announced)
    }

    @Test fun withoutATagalogVoiceItIsSaidInEnglishAndWithNoVoiceNotAtAll() {
        val line=SpokenLine("Susunod: Sarili ko.","fil","Next: Sarili ko.")
        val english=Phone("en"); queue(english).say(line,true)
        assertEquals(listOf("en" to "Next: Sarili ko."),english.spoken)
        val both=Phone("en","fil"); queue(both).say(line,true)
        assertEquals(listOf("fil" to "Susunod: Sarili ko."),both.spoken)
        var finished=0
        val silent=queue(Phone())
        assertFalse(silent.canSay(line)); assertTrue(silent.canSay(slower)); assertFalse(queue(Phone("en")).canSay(SpokenLine(" ","en")))
        silent.say(SpokenLine(line.text,"fil",line.english) {finished++},true)
        assertEquals(1,finished)
    }

    @Test fun aClipThatCannotBePlayedIsSaidByThePhone() {
        output.broken=true
        val phone=Phone("en"); queue(phone).say(slower,true)
        assertEquals(listOf("en" to slower.text),phone.spoken)
    }

    @Test fun aNewResultCutsOffWhateverIsSaidAndACutOffAnnouncementCountsAsSaid() {
        val phone=Phone("en"); val voice=queue(phone); var announced=0
        voice.say(SpokenLine("Left side done. Next: Right side, Elbow flexion.","en") {announced++},false)
        voice.say(slower,true)
        assertEquals(1,announced); assertEquals(listOf("slower"),output.played.last())
        voice.say(SpokenLine("Next: My own exercise.","en") {announced++},false)
        voice.say(slower,true)
        assertEquals(2,announced); assertTrue(phone.spoken.isEmpty())
        voice.stop(); output.end(); phone.end()
        assertEquals(2,announced)
    }
}
