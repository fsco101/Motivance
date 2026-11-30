package com.motivance.feature.exercise

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import com.motivance.R
import com.motivance.designsystem.MotivanceTheme
import com.motivance.domain.*
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

/** #180: following the therapist's video or the animated guide on the exercise's start screen. */
class DemoSourceCardTest {
    @get:Rule val compose=createComposeRule()
    private val base get()=InstrumentationRegistry.getInstrumentation().targetContext
    private val video=DemoVideo("d1","t1","e1",1280,720,30_000,"m","p","")
    private val animation="ANIMATED GUIDE"

    private fun show(choice:DemoChoice?,url:String?,linkFailed:Boolean,picks:MutableList<DemoChoice> = mutableListOf()) {
        compose.setContent {
            var current by remember {mutableStateOf(choice)}
            MotivanceTheme {Surface {Column(Modifier.verticalScroll(rememberScrollState())) {
                DemoSourceCard(ExerciseDemo("pv1","e1",video,current),url,linkFailed,{picks+=it; current=it}) {Text(animation)}
            }}}
        }
    }
    private fun option(label:Int)=compose.onNodeWithText(base.getString(label))

    @Test fun choosingTheAnimationShowsItAndIsPassedOn() {
        val picks=mutableListOf<DemoChoice>()
        show(null,null,linkFailed=false,picks)
        option(R.string.demo_source_video).assertIsSelected()
        option(R.string.demo_source_animation).assertIsNotSelected().performClick()
        assertEquals(listOf(DemoChoice.ANIMATION),picks)
        compose.onNodeWithText(animation).assertIsDisplayed()
        compose.onNodeWithText(base.getString(R.string.demo_source_unavailable)).assertDoesNotExist()
    }

    @Test fun withoutALinkTheAnimationShowsAndSaysWhy() {
        show(DemoChoice.VIDEO,null,linkFailed=true)
        compose.onNodeWithText(animation).assertIsDisplayed()
        compose.onNodeWithText(base.getString(R.string.demo_source_unavailable)).assertIsDisplayed()
    }

    @Test fun aVideoThatFailsToPlayGivesWayToTheAnimation() {
        show(DemoChoice.VIDEO,"file:///nowhere/missing.mp4",linkFailed=false)
        compose.waitUntil(10_000) {compose.onAllNodesWithText(animation).fetchSemanticsNodes().isNotEmpty()}
        compose.onNodeWithText(base.getString(R.string.demo_source_unavailable)).assertIsDisplayed()
    }

    /** A real video, recorded on this device as a session recording is. */
    private fun recorded():java.io.File {
        val file=java.io.File(base.cacheDir,"session-video/demo-source-test.mp4").apply {delete()}
        val recorder=SessionRecorder(file)
        val points=List(33) {Landmark(.5f,.5f,1f)}
        var taken=0
        val began=System.currentTimeMillis()
        while(taken<45 && System.currentTimeMillis()-began<20_000) {
            val bitmap=android.graphics.Bitmap.createBitmap(720,960,android.graphics.Bitmap.Config.ARGB_8888).apply {eraseColor(android.graphics.Color.DKGRAY)}
            if(recorder.offer(VideoFrame(bitmap,points,false,ExerciseRules(),TrackingQuality.READY,90.0,"Elbow flexion"))) taken++
            Thread.sleep(33)
        }
        val latch=java.util.concurrent.CountDownLatch(1)
        var result:java.io.File?=null
        recorder.finish {result=it; latch.countDown()}
        latch.await(10,java.util.concurrent.TimeUnit.SECONDS)
        return result!!
    }

    @Test fun aPlayableVideoStaysWithItsSoundButton() {
        val file=recorded()
        try {
            show(DemoChoice.VIDEO,android.net.Uri.fromFile(file).toString(),linkFailed=false)
            compose.onNodeWithText(base.getString(R.string.demo_source_sound_on)).assertIsDisplayed()
            Thread.sleep(3000); compose.waitForIdle()
            // It played rather than failing: no animation in its place, and no apology.
            compose.onNodeWithText(animation).assertDoesNotExist()
            compose.onNodeWithText(base.getString(R.string.demo_source_unavailable)).assertDoesNotExist()
            compose.onNodeWithText(base.getString(R.string.demo_source_sound_on)).performClick()
            compose.onNodeWithText(base.getString(R.string.demo_source_sound_off)).assertIsDisplayed()
        } finally {file.delete()}
    }
}
