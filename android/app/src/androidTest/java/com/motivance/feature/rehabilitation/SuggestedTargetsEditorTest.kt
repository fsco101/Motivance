package com.motivance.feature.rehabilitation

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.dp
import androidx.test.platform.app.InstrumentationRegistry
import com.motivance.R
import com.motivance.designsystem.MotivanceTheme
import com.motivance.domain.*
import org.junit.*
import org.junit.Assert.*

/** Choosing a built-in exercise fills in its suggested starting values, as the web's suggested-targets.spec.ts. */
class SuggestedTargetsEditorTest {
    @get:Rule val compose=createComposeRule()
    private val context get()=InstrumentationRegistry.getInstrumentation().targetContext
    private val preset=CatalogueExercise("v20","Seated chin to chest","joint-angle-v1","Lower your chin.","e20",joint=BodyJoint.NECK,
        suggested=SuggestedTargets(15.0,30.0,5,2000,15.0,1000,30000),limitedReading=true,guideView=GuideView.SIDE)
    private val state=RehabilitationState(owner="therapist",workspace=RehabWorkspace(patients=listOf(LinkedPatient("patient","Fixture patient")),
        catalogue=listOf(preset,CatalogueExercise("elbow","Fixture elbow","elbow-flexion-v1","Bend and straighten the elbow."))))

    private fun show(existing:PrescriptionSummary?=null,publish:(PrescriptionDraft)->Unit={}) {
        compose.setContent {MotivanceTheme {Surface {Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
            PrescriptionEditor(state,"patient",existing,onPublish=publish)
        }}}}
    }

    @Test fun choosingAPresetFillsItsSuggestedValuesAndSaysSo() {
        var submitted:PrescriptionDraft?=null
        show {submitted=it}
        compose.onAllNodesWithText(context.getString(R.string.exercise_limited_reading),substring=true).onFirst().performScrollTo().assertIsDisplayed()
        compose.onAllNodesWithText(context.getString(R.string.exercise_suggested_applied)).assertCountEquals(0)
        compose.onNodeWithText("Seated chin to chest").performScrollTo().performClick()
        compose.onNodeWithText(context.getString(R.string.exercise_suggested_applied)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(context.getString(R.string.publish_prescription)).performScrollTo().performClick()
        val draft=submitted!!
        assertEquals(15.0,draft.low,0.0); assertEquals(30.0,draft.high,0.0); assertEquals(5,draft.repetitions)
        assertEquals(1000,draft.minimumCycleMs); assertEquals(30000,draft.maximumCycleMs); assertEquals(2000,draft.peakHoldMs); assertEquals(15.0,draft.maxTrunkLean,0.0)
    }

    @Test fun anExerciseWithoutASuggestionClearsTheNoteAndKeepsTheValues() {
        var submitted:PrescriptionDraft?=null
        show {submitted=it}
        compose.onNodeWithText("Seated chin to chest").performScrollTo().performClick()
        compose.onNodeWithText("Fixture elbow").performScrollTo().performClick()
        compose.onAllNodesWithText(context.getString(R.string.exercise_suggested_applied)).assertCountEquals(0)
        compose.onNodeWithText(context.getString(R.string.publish_prescription)).performScrollTo().performClick()
        assertEquals(30.0,submitted!!.high,0.0)
    }

    @Test fun editingAPlanKeepsItsSavedValues() {
        val existing=PrescriptionSummary("assignment","version","patient","elbow",1,"left",20.0,90.0,8,"{}")
        var submitted:PrescriptionDraft?=null
        show(existing) {submitted=it}
        compose.onNodeWithText("Seated chin to chest").performScrollTo().performClick()
        compose.onAllNodesWithText(context.getString(R.string.exercise_suggested_applied)).assertCountEquals(0)
        compose.onNodeWithText(context.getString(R.string.publish_prescription)).performScrollTo().performClick()
        assertEquals(90.0,submitted!!.high,0.0); assertEquals(8,submitted!!.repetitions)
    }
}
