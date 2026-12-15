package com.motivance.feature.guide

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.dp
import androidx.test.platform.app.InstrumentationRegistry
import com.motivance.data.local.GuideJson
import com.motivance.designsystem.MotivanceTheme
import com.motivance.domain.*
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

/** The chat on a phone, with the answers the app ships. */
class GuideSheetTest {
    @get:Rule val compose=createComposeRule()
    private val guide=Guide(GuideJson.read(InstrumentationRegistry.getInstrumentation().targetContext.assets.open(GuideJson.ASSET).bufferedReader().use {it.readText()}))
    private var opened:String?=null

    private fun show(role:UserRole=UserRole.PATIENT) = compose.setContent {
        var state by remember {mutableStateOf(GuideState(role,guide))}
        MotivanceTheme {
            GuideChat(state,"HOME",{state=state.copy(turns=state.turns+GuideTurn(it,null,guide.ask(role,it)))},
                {state=state.copy(turns=state.turns+GuideTurn(null,it,GuideReply.Answer(it,guide.relatedTo(role,it))))},{opened=it},{})
        }
    }

    @Test fun answersATypedQuestionAndOpensThePage() {
        show()
        compose.onNodeWithTag("moti-question").performTextInput("how do I cancel my booking")
        compose.onNodeWithTag("moti-question").performImeAction()
        compose.onNodeWithText("Open Bookings").performScrollTo().performClick()
        assertEquals("BOOKINGS",opened)
    }

    @Test fun aTappedSuggestionIsAnswered() {
        show()
        compose.onNodeWithText("How do I book a session?").performScrollTo().performClick()
        compose.onNodeWithText("Open the booking page").performScrollTo().assertIsDisplayed()
    }

    @Test fun aHealthQuestionGetsEmergencyHelpAndTheTherapist() {
        show()
        compose.onNodeWithTag("moti-question").performTextInput("my chest hurts")
        compose.onNodeWithTag("moti-question").performImeAction()
        compose.onNodeWithText("call your local emergency number",substring=true).assertIsDisplayed()
        compose.onNodeWithText("Open Messages").performScrollTo().performClick()
        assertEquals("MESSAGES",opened)
    }

    /** Laid out as the workspace lays it out: the page scrolls inside pull-to-refresh, under the button. */
    @OptIn(ExperimentalMaterial3Api::class)
    @Test fun theButtonStepsAsideOnTheWayDownAndOpensTheSheet() {
        val vm=GuideViewModel(InstrumentationRegistry.getInstrumentation().targetContext).apply {configure("person",UserRole.THERAPIST)}
        compose.setContent {
            MotivanceTheme {
                val scroll=remember {GuideScroll()}
                var open by remember {mutableStateOf(false)}
                if(open) GuideSheet(vm,"PATIENTS",{opened=it; open=false}) {open=false}
                Scaffold(floatingActionButton={GuideButton(!scroll.away) {open=true}}) {padding ->
                    PullToRefreshBox(false,{},Modifier.padding(padding).nestedScroll(scroll)) {
                        Column(Modifier.testTag("page").fillMaxSize().verticalScroll(rememberScrollState())) {repeat(60) {Text("Row $it",Modifier.padding(16.dp))}}
                    }
                }
            }
        }
        compose.onNodeWithTag("moti-button").assertIsDisplayed()
        compose.onNodeWithTag("page").performTouchInput {swipeUp()}
        compose.onNodeWithTag("moti-button").assertDoesNotExist()
        compose.onNodeWithTag("page").performTouchInput {swipeDown(startY=centerY,endY=centerY+height/4)}
        compose.onNodeWithTag("moti-button").performClick()
        // The answers are read from the app on first opening.
        compose.waitUntil(10_000) {compose.onAllNodesWithText("How do I invite a patient?").fetchSemanticsNodes().isNotEmpty()}
        compose.onNodeWithText("How do I invite a patient?").performClick()
        compose.onNodeWithText("Open Patients").performScrollTo().performClick()
        assertEquals("PATIENTS",opened)
    }
}
