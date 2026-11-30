package com.motivance.feature.exercise

import android.content.res.Configuration
import android.graphics.Bitmap
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Surface
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.*
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.*
import androidx.test.platform.app.InstrumentationRegistry
import com.motivance.R
import com.motivance.designsystem.MotivanceTheme
import com.motivance.domain.*
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import java.io.File
import java.util.Locale

/** #178: the therapist's demonstration videos, one card per exercise. */
class DemoVideosScreenTest {
    @get:Rule val compose=createComposeRule()
    private val base get()=InstrumentationRegistry.getInstrumentation().targetContext
    private val elbow=CatalogueExercise("v1","Elbow flexion","elbow-flexion-v1","Bend.","e1")
    private val video=DemoVideo("d1","t1","e1",1280,720,45_000,"m","p","2026-11-30T00:00:00Z")
    private val calls=mutableListOf<String>()

    private fun show(state:DemoVideoState) {
        compose.setContent {MotivanceTheme {Surface {Column(Modifier.verticalScroll(rememberScrollState())) {
            DemoVideosScreen(listOf(elbow),state,{calls+="choose:${it.exerciseId}"},{calls+="record:${it.exerciseId}"},{calls+="watch:${it.id}"}) {calls+="remove:${it.exerciseId}"}
        }}}}
    }
    private fun press(label:Int)=compose.onNodeWithText(base.getString(label)).performScrollTo().performClick()

    @Test fun beforeAnyVideoItSaysWhoWillSeeItAndOffersToChooseOrRecord() {
        show(DemoVideoState(videos=emptyMap()))
        compose.onNodeWithText("• "+base.getString(R.string.demo_notice2)).assertExists()
        compose.onNodeWithText(base.getString(R.string.demo_no_video)).performScrollTo().assertIsDisplayed()
        press(R.string.demo_choose); press(R.string.demo_record)
        assertEquals(listOf("choose:e1","record:e1"),calls)
        compose.onNodeWithText(base.getString(R.string.demo_watch)).assertDoesNotExist()
    }

    @Test fun withAVideoItCanBeWatchedReplacedAndRemovedAfterConfirming() {
        show(DemoVideoState(videos=mapOf("e1" to video)))
        press(R.string.demo_watch); press(R.string.demo_replace_choose)
        press(R.string.demo_remove)
        compose.onNodeWithText(base.getString(R.string.demo_remove_title,"Elbow flexion")).assertIsDisplayed()
        compose.onAllNodesWithText(base.getString(R.string.demo_remove)).filterToOne(hasAnyAncestor(isDialog())).performClick()
        assertEquals(listOf("watch:d1","choose:e1","remove:e1"),calls)
    }

    @Test fun whileUploadingItShowsHowFarAndOffersNothingElse() {
        show(DemoVideoState(videos=emptyMap(),working=DemoWork("e1",DemoStep.UPLOADING,.5f)))
        compose.onNodeWithText(base.getString(R.string.demo_uploading,50)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(base.getString(R.string.demo_choose)).assertDoesNotExist()
    }

    @Test fun aFailedUploadSaysSoOnItsCard() {
        show(DemoVideoState(videos=emptyMap(),failed="e1"))
        compose.onNodeWithText(base.getString(R.string.demo_failed_here)).performScrollTo().assertIsDisplayed()
    }

    @Test fun inFilipinoAtDoubleFontTheButtonsFit() {
        val config=Configuration(base.resources.configuration).apply {setLocale(Locale.forLanguageTag("fil")); fontScale=2f}
        val localized=base.createConfigurationContext(config)
        compose.setContent {
            CompositionLocalProvider(LocalContext provides localized,LocalConfiguration provides config,LocalDensity provides Density(base.resources.displayMetrics.density,2f)) {
                MotivanceTheme {Surface {Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp)) {
                    DemoVideosScreen(listOf(elbow),DemoVideoState(videos=mapOf("e1" to video)),{},{},{}) {}
                }}}
            }
        }
        listOf(R.string.demo_watch,R.string.demo_replace_choose,R.string.demo_record,R.string.demo_remove).forEach {
            val button=compose.onNode(hasText(localized.getString(it)) and hasClickAction())
            button.performScrollTo().assertIsDisplayed()
            assertTrue(button.fetchSemanticsNode().boundsInRoot.height/base.resources.displayMetrics.density>=48f)
        }
        File(base.getExternalFilesDir(null),"demo-videos-large-fil.png").outputStream().use {compose.onRoot().captureToImage().asAndroidBitmap().compress(Bitmap.CompressFormat.PNG,100,it)}
    }
}
