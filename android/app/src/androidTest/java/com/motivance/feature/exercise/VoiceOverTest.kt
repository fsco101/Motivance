package com.motivance.feature.exercise

import android.os.SystemClock
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.*
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** The recorded voice on a device: the real clips from the app, opened and played to the end by the phone's media player. */
class VoiceOverTest {
    private val instrumentation=InstrumentationRegistry.getInstrumentation()
    private fun onMain(run:()->Unit)=instrumentation.runOnMainSync(run)

    @Test fun joinedClipsPlayInFullInBothLanguagesWithoutAPhoneVoice() {
        lateinit var voice:VoiceOver
        onMain {voice=VoiceOver(instrumentation.targetContext)}
        val done=CountDownLatch(2)
        val started=SystemClock.elapsedRealtime()
        onMain {
            // Asked before the phone's own voice has started, so only the clips can say these.
            val english=SpokenLine("Good effort today: 8 of 10.","en") {done.countDown()}
            val tagalog=SpokenLine("Tapos na ang Kaliwang bahagi. Susunod: Kanang bahagi, Pagbaluktot ng siko.","fil") {done.countDown()}
            assertTrue(voice.canSay(english)); assertTrue(voice.canSay(tagalog))
            voice.say(english,true); voice.say(tagalog,false)
        }
        assertTrue("both lines end",done.await(30,TimeUnit.SECONDS))
        // Heard one after the other, not skipped.
        assertTrue(SystemClock.elapsedRealtime()-started>4_000)
        onMain {voice.release()}
    }

    @Test fun stoppingEndsTheLineAtOnce() {
        lateinit var voice:VoiceOver
        onMain {voice=VoiceOver(instrumentation.targetContext)}
        val done=CountDownLatch(1)
        onMain {voice.say(SpokenLine("Target reached. Keep going until the time is up.","en") {done.countDown()},true); voice.stop()}
        assertTrue(done.await(1,TimeUnit.SECONDS))
        onMain {voice.release(); assertFalse(voice.canSay(SpokenLine("Great!","en")))}
    }
}
