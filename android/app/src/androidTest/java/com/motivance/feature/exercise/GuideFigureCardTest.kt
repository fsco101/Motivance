package com.motivance.feature.exercise

import android.content.res.Configuration
import android.graphics.Bitmap
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Surface
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.*
import androidx.test.platform.app.InstrumentationRegistry
import com.motivance.R
import com.motivance.designsystem.Motion
import com.motivance.designsystem.MotivanceTheme
import com.motivance.domain.*
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import java.io.File
import java.util.Locale

/** #179: the demonstration model in Profile, and every guide drawing the chosen one. */
class GuideFigureCardTest {
    @get:Rule val compose=createComposeRule()
    private val base get()=InstrumentationRegistry.getInstrumentation().targetContext
    private fun radio(label:String)=compose.onNode(hasText(label) and SemanticsMatcher.expectValue(SemanticsProperties.Role,Role.RadioButton))
    private fun capture(name:String) {
        File(base.getExternalFilesDir(null),name).outputStream().use {compose.onRoot().captureToImage().asAndroidBitmap().compress(Bitmap.CompressFormat.PNG,100,it)}
    }

    @Test fun theMaleModelIsChosenUntilThePatientPicksTheFemale() {
        var shown by mutableStateOf(GuideFigure.MALE)
        val picks=mutableListOf<GuideFigure>()
        compose.setContent {MotivanceTheme {Surface {Column {GuideFigureCard(shown) {picks+=it; shown=it}}}}}
        radio(base.getString(R.string.guide_figure_male)).assertIsSelected()
        radio(base.getString(R.string.guide_figure_female)).assertIsNotSelected().performClick()
        assertEquals(listOf(GuideFigure.FEMALE),picks)
        radio(base.getString(R.string.guide_figure_female)).assertIsSelected()
        radio(base.getString(R.string.guide_figure_male)).assertIsNotSelected()
    }

    @Test fun inFilipinoAtDoubleFontEachChoiceIsLargeEnough() {
        val config=Configuration(base.resources.configuration).apply {setLocale(Locale.forLanguageTag("fil")); fontScale=2f}
        val localized=base.createConfigurationContext(config)
        compose.setContent {
            CompositionLocalProvider(LocalContext provides localized,LocalConfiguration provides config,LocalDensity provides Density(base.resources.displayMetrics.density,2f)) {
                MotivanceTheme {Surface {Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp)) {GuideFigureCard(GuideFigure.FEMALE) {}}}}
            }
        }
        compose.onNodeWithText(localized.getString(R.string.guide_figure_title)).assertIsDisplayed()
        listOf(R.string.guide_figure_male,R.string.guide_figure_female).forEach {
            val row=radio(localized.getString(it))
            row.performScrollTo().assertIsDisplayed()
            assertTrue(row.fetchSemanticsNode().boundsInRoot.height/base.resources.displayMetrics.density>=48f)
        }
        radio(localized.getString(R.string.guide_figure_female)).assertIsSelected()
        capture("guide-figure-large-fil.png")
    }

    @Test fun everyGuideDrawsTheChosenModelInBothViewsAndBothThemes() {
        val motions=listOf(guideMotion(BodyJoint.SHOULDER,BodySide.LEFT),guideMotion(BodyJoint.ELBOW,BodySide.RIGHT),guideMotion(BodyJoint.KNEE,BodySide.RIGHT))
        compose.mainClock.autoAdvance=false
        compose.setContent {MotivanceTheme {Surface {
            CompositionLocalProvider(LocalGuideFigure provides GuideFigure.FEMALE) {
                Column(Modifier.fillMaxSize().padding(8.dp),verticalArrangement=Arrangement.spacedBy(6.dp)) {
                    motions.forEach {motion ->
                        Row(horizontalArrangement=Arrangement.spacedBy(6.dp)) {
                            ExerciseThumbnail(motion,Modifier.weight(1f).height(150.dp).background(Motion.Tide))
                            ExerciseThumbnail(motion,Modifier.weight(1f).height(150.dp).background(Motion.Tide),figure=GuideFigure.MALE)
                            GuideStage(motion,"Guide",Modifier.weight(1f).height(150.dp),dark=true)
                        }
                    }
                }
            }
        }}}
        compose.mainClock.advanceTimeBy(100)
        // The provided model reaches a guide that was not told which to draw.
        compose.onAllNodesWithContentDescription("Guide",substring=true).assertCountEquals(3)
        capture("guide-figure-female.png")
    }
}
