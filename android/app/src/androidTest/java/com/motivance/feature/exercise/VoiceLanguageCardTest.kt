package com.motivance.feature.exercise

import android.content.res.Configuration
import android.graphics.Bitmap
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
import com.motivance.designsystem.MotivanceTheme
import com.motivance.domain.VoiceLanguage
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import java.io.File
import java.util.Locale

/** #177: the voice-over language in Profile, and Listen beside an exercise's instructions. */
class VoiceLanguageCardTest {
    @get:Rule val compose=createComposeRule()
    private val base get()=InstrumentationRegistry.getInstrumentation().targetContext
    private fun radio(label:String)=compose.onNode(hasText(label) and SemanticsMatcher.expectValue(SemanticsProperties.Role,Role.RadioButton))

    @Test fun choosingTagalogWithATagalogVoiceSaysNothingMore() {
        var current by mutableStateOf(VoiceLanguage.ENGLISH)
        val picks=mutableListOf<VoiceLanguage>()
        compose.setContent {MotivanceTheme {Surface {Column {VoiceLanguageCard(current,tagalogVoice=true,{picks+=it; current=it}) {}}}}}
        radio(base.getString(R.string.voice_language_english)).assertIsSelected()
        radio(base.getString(R.string.voice_language_tagalog)).performClick()
        assertEquals(listOf(VoiceLanguage.TAGALOG),picks)
        radio(base.getString(R.string.voice_language_tagalog)).assertIsSelected()
        compose.onNodeWithText(base.getString(R.string.voice_language_no_tagalog)).assertDoesNotExist()
    }

    @Test fun withoutATagalogVoiceTheCardSaysSoAndOffersToGetOne() {
        var asked=0
        compose.setContent {MotivanceTheme {Surface {Column {VoiceLanguageCard(VoiceLanguage.TAGALOG,tagalogVoice=false,{}) {asked++}}}}}
        compose.onNodeWithText(base.getString(R.string.voice_language_no_tagalog)).assertIsDisplayed()
        compose.onNodeWithText(base.getString(R.string.voice_language_get_voice)).performClick()
        assertEquals(1,asked)
    }

    @Test fun englishChosenNeedsNoTagalogVoice() {
        compose.setContent {MotivanceTheme {Surface {Column {VoiceLanguageCard(VoiceLanguage.ENGLISH,tagalogVoice=false,{}) {}}}}}
        compose.onNodeWithText(base.getString(R.string.voice_language_no_tagalog)).assertDoesNotExist()
    }

    @Test fun listenReadsAndStopEndsIt() {
        var reading by mutableStateOf(false)
        compose.setContent {MotivanceTheme {Surface {Column {InstructionsCard("Bend your elbow.",canListen=true,reading=reading,{reading=true}) {reading=false}}}}}
        compose.onNodeWithText("Bend your elbow.").assertIsDisplayed()
        compose.onNodeWithText(base.getString(R.string.instructions_listen)).performClick()
        compose.onNodeWithText(base.getString(R.string.instructions_stop)).performClick()
        compose.onNodeWithText(base.getString(R.string.instructions_listen)).assertIsDisplayed()
    }

    @Test fun withoutAnyVoiceTheInstructionsAreStillShown() {
        compose.setContent {MotivanceTheme {Surface {Column {InstructionsCard("Bend your elbow.",canListen=false,reading=false,{}) {}}}}}
        compose.onNodeWithText("Bend your elbow.").assertIsDisplayed()
        compose.onNodeWithText(base.getString(R.string.instructions_listen)).assertDoesNotExist()
    }

    @Test fun inFilipinoAtDoubleFontTheCardFits() {
        val config=Configuration(base.resources.configuration).apply {setLocale(Locale.forLanguageTag("fil")); fontScale=2f}
        val localized=base.createConfigurationContext(config)
        compose.setContent {
            CompositionLocalProvider(LocalContext provides localized,LocalConfiguration provides config,LocalDensity provides Density(base.resources.displayMetrics.density,2f)) {
                MotivanceTheme {Surface {Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp)) {
                    VoiceLanguageCard(VoiceLanguage.TAGALOG,tagalogVoice=false,{}) {}
                    InstructionsCard("Ibaluktot ang siko.",canListen=true,reading=false,{}) {}
                }}}
            }
        }
        listOf(R.string.voice_language_english,R.string.voice_language_tagalog).forEach {
            val row=radio(localized.getString(it)); row.performScrollTo().assertIsDisplayed()
            assertTrue(row.fetchSemanticsNode().boundsInRoot.height/base.resources.displayMetrics.density>=48f)
        }
        compose.onNodeWithText(localized.getString(R.string.voice_language_get_voice)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(localized.getString(R.string.instructions_listen)).performScrollTo().assertIsDisplayed()
        File(base.getExternalFilesDir(null),"voice-language-large-fil.png").outputStream().use {compose.onRoot().captureToImage().asAndroidBitmap().compress(Bitmap.CompressFormat.PNG,100,it)}
    }
}
