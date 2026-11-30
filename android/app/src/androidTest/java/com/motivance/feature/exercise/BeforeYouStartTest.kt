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
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.*
import androidx.test.platform.app.InstrumentationRegistry
import com.motivance.R
import com.motivance.designsystem.MotivanceTheme
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import java.io.File
import java.util.Locale

/** #181: "Before you start" ahead of a prescribed exercise, and the warning when something is left unchecked. */
class BeforeYouStartTest {
    @get:Rule val compose=createComposeRule()
    private val base get()=InstrumentationRegistry.getInstrumentation().targetContext
    private var ready=0; private var rested=0; private var messaged=0

    private fun show(canMessage:Boolean=true) {
        compose.setContent {MotivanceTheme {Surface {Column(Modifier.verticalScroll(rememberScrollState())) {
            BeforeYouStart({ready++},{rested++},if(canMessage) ({messaged++}) else null)
        }}}}
    }
    private fun tick(item:Int)=compose.onNodeWithText(base.getString(item)).performScrollTo().performClick()
    private fun press(label:Int)=compose.onNodeWithText(base.getString(label)).performScrollTo().performClick()
    private fun tickAll()=listOf(R.string.safety_sleep,R.string.safety_helper,R.string.safety_blood_pressure).forEach(::tick)

    @Test fun everythingCheckedStartsWithoutAWarning() {
        show()
        tickAll()
        press(R.string.safety_continue)
        assertEquals(1,ready)
        compose.onNodeWithText(base.getString(R.string.safety_warning_title)).assertDoesNotExist()
    }

    @Test fun eachItemIsACheckboxThatTicksFromItsSentence() {
        show()
        val sleep=compose.onNode(hasText(base.getString(R.string.safety_sleep)) and SemanticsMatcher.expectValue(SemanticsProperties.Role,Role.Checkbox))
        sleep.assertIsOff()
        tick(R.string.safety_sleep)
        sleep.assertIsOn()
    }

    @Test fun anUncheckedItemWarnsAndNamesIt() {
        show()
        tick(R.string.safety_sleep); tick(R.string.safety_helper)
        press(R.string.safety_continue)
        assertEquals(0,ready)
        compose.onNodeWithText(base.getString(R.string.safety_warning_title)).assertIsDisplayed()
        // The unchecked item shows twice, as its checkbox and in the warning's list; a checked one only as its checkbox.
        compose.onAllNodesWithText(base.getString(R.string.safety_blood_pressure),substring=true,useUnmergedTree=true).assertCountEquals(2)
        compose.onAllNodesWithText(base.getString(R.string.safety_sleep),substring=true,useUnmergedTree=true).assertCountEquals(1)
    }

    @Test fun restForNowLeavesWithoutStarting() {
        show()
        press(R.string.safety_continue)
        press(R.string.safety_rest)
        assertEquals(1,rested); assertEquals(0,ready)
    }

    @Test fun messageMyTherapistShowsOnlyWhenThePatientCanMessage() {
        show(canMessage=false)
        press(R.string.safety_continue)
        compose.onNodeWithText(base.getString(R.string.safety_message)).assertDoesNotExist()
    }

    @Test fun messageMyTherapistOpensTheConversation() {
        show()
        press(R.string.safety_continue)
        press(R.string.safety_message)
        assertEquals(1,messaged); assertEquals(0,ready)
    }

    @Test fun continueAnywayStartsAfterTheWarning() {
        show()
        press(R.string.safety_continue)
        press(R.string.safety_continue_anyway)
        assertEquals(1,ready)
    }

    @Test fun checkingTheRestAfterTheWarningClearsIt() {
        show()
        press(R.string.safety_continue)
        tickAll()
        compose.onNodeWithText(base.getString(R.string.safety_warning_title)).assertDoesNotExist()
        press(R.string.safety_continue)
        assertEquals(1,ready)
    }

    @Test fun inFilipinoAtDoubleFontTheWarningAndItsActionsFit() {
        val config=Configuration(base.resources.configuration).apply {setLocale(Locale.forLanguageTag("fil")); fontScale=2f}
        val localized=base.createConfigurationContext(config)
        compose.setContent {
            CompositionLocalProvider(LocalContext provides localized,LocalConfiguration provides config,LocalDensity provides Density(base.resources.displayMetrics.density,2f)) {
                MotivanceTheme {Surface {Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp)) {
                    BeforeYouStart({ready++},{rested++}) {messaged++}
                }}}
            }
        }
        compose.onNodeWithText(localized.getString(R.string.safety_title)).assertIsDisplayed()
        compose.onNodeWithText(localized.getString(R.string.safety_continue)).performScrollTo().performClick()
        compose.onNodeWithText(localized.getString(R.string.safety_warning_title)).performScrollTo().assertIsDisplayed()
        listOf(R.string.safety_rest,R.string.safety_message,R.string.safety_continue_anyway).forEach {
            val button=compose.onNode(hasText(localized.getString(it)) and hasClickAction())
            button.performScrollTo().assertIsDisplayed()
            assertTrue(button.fetchSemanticsNode().boundsInRoot.height/base.resources.displayMetrics.density>=48f)
        }
        File(base.getExternalFilesDir(null),"before-you-start-large-fil.png").outputStream().use {compose.onRoot().captureToImage().asAndroidBitmap().compress(Bitmap.CompressFormat.PNG,100,it)}
        compose.onNodeWithText(localized.getString(R.string.safety_rest)).performScrollTo().performClick()
        assertEquals(1,rested)
    }
}
