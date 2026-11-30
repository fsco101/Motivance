package com.motivance.feature.exercise

import android.content.Context
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.motivance.R
import com.motivance.designsystem.ClinicalCard
import com.motivance.designsystem.Toaster
import com.motivance.designsystem.ToastTone
import com.motivance.domain.GuideFigure
import com.motivance.domain.PreferenceRepository
import com.motivance.domain.VoiceLanguage
import androidx.annotation.StringRes
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** The model every guide on screen draws, provided once at the top of the app. */
val LocalGuideFigure=staticCompositionLocalOf {GuideFigure.MALE}

/** A copy of each account's choice on the phone, so it holds offline. */
interface ChoiceCache<T:Any> {
    fun read(owner:String):T?
    fun write(owner:String,value:T?)
}
interface GuideFigureCache:ChoiceCache<GuideFigure>
interface VoiceLanguageCache:ChoiceCache<VoiceLanguage>

/** One file per kind of choice, keyed by account. */
open class PhoneChoiceCache<T:Any>(context:Context,file:String,private val decode:(String?)->T?,private val encode:(T)->String):ChoiceCache<T> {
    private val prefs=context.getSharedPreferences(file,Context.MODE_PRIVATE)
    override fun read(owner:String)=decode(prefs.getString(owner,null))
    override fun write(owner:String,value:T?) {prefs.edit().apply {if(value==null) remove(owner) else putString(owner,encode(value))}.apply()}
}
class PhoneGuideFigureCache @Inject constructor(@ApplicationContext context:Context):
    PhoneChoiceCache<GuideFigure>(context,"guide_figure",GuideFigure::of,GuideFigure::wire),GuideFigureCache
class PhoneVoiceLanguageCache @Inject constructor(@ApplicationContext context:Context):
    PhoneChoiceCache<VoiceLanguage>(context,"voice_language",VoiceLanguage::of,VoiceLanguage::code),VoiceLanguageCache

data class AccountChoiceState<T:Any>(val owner:String?=null,val chosen:T?=null)
/** Until the patient chooses, the original drawing: the male model. */
val AccountChoiceState<GuideFigure>.shown @JvmName("shownFigure") get()=chosen ?: GuideFigure.MALE

/**
 * A patient's own choice kept on the account, so the web matches, and on the phone so it works offline (#179, #177). The phone's
 * copy shows at once; the account's then replaces it. A save that fails goes back to what was there, and says so.
 */
abstract class AccountChoiceViewModel<T:Any>(private val cache:ChoiceCache<T>,private val toasts:Toaster,
    @StringRes private val saved:Int,@StringRes private val failed:Int):ViewModel() {
    private val mutable=MutableStateFlow(AccountChoiceState<T>())
    val state=mutable.asStateFlow()
    protected abstract suspend fun load():T?
    protected abstract suspend fun save(value:T)

    fun configure(owner:String?) {
        if(owner==mutable.value.owner) return
        mutable.value=AccountChoiceState(owner,owner?.let(cache::read))
        if(owner==null) return
        viewModelScope.launch {
            try {
                val stored=load()
                if(mutable.value.owner==owner) {cache.write(owner,stored); mutable.update {it.copy(chosen=stored)}}
            } catch(e:CancellationException) {throw e} catch(_:Exception) {}
        }
    }

    fun choose(value:T) {
        val owner=mutable.value.owner ?: return
        val before=mutable.value.chosen
        if(before==value) return
        mutable.update {it.copy(chosen=value)}; cache.write(owner,value)
        viewModelScope.launch {
            try {save(value); toasts.show(saved)}
            catch(e:CancellationException) {throw e}
            catch(_:Exception) {
                if(mutable.value.owner==owner) {cache.write(owner,before); mutable.update {it.copy(chosen=before)}}
                toasts.show(failed,ToastTone.ERROR)
            }
        }
    }
}

@HiltViewModel class GuideFigureViewModel @Inject constructor(private val repository:PreferenceRepository,cache:GuideFigureCache,toasts:Toaster):
    AccountChoiceViewModel<GuideFigure>(cache,toasts,R.string.guide_figure_saved,R.string.guide_figure_failed) {
    override suspend fun load()=repository.loadGuideFigure()
    override suspend fun save(value:GuideFigure)=repository.saveGuideFigure(value)
}

@HiltViewModel class VoiceLanguageViewModel @Inject constructor(private val repository:PreferenceRepository,cache:VoiceLanguageCache,toasts:Toaster):
    AccountChoiceViewModel<VoiceLanguage>(cache,toasts,R.string.voice_language_saved,R.string.voice_language_failed) {
    override suspend fun load()=repository.loadVoiceLanguage()
    override suspend fun save(value:VoiceLanguage)=repository.saveVoiceLanguage(value)
}

/** The patient's chosen voice-over language, or null to follow the app's language, provided once at the top of the app. */
val LocalVoiceLanguage=staticCompositionLocalOf<VoiceLanguage?> {null}

/** The choice in Profile: each model as a still at the target of an arm raise, which shows the whole person from the front. */
@Composable fun GuideFigureCard(shown:GuideFigure,choose:(GuideFigure)->Unit) {
    ClinicalCard(Modifier.testTag("guide_figure")) {
        Text(stringResource(R.string.guide_figure_title),style=MaterialTheme.typography.titleLarge,modifier=Modifier.semantics {heading()})
        Text(stringResource(R.string.guide_figure_detail),style=MaterialTheme.typography.bodyMedium,color=MaterialTheme.colorScheme.onSurfaceVariant)
        Column(Modifier.selectableGroup(),verticalArrangement=Arrangement.spacedBy(8.dp)) {
            listOf(GuideFigure.MALE to R.string.guide_figure_male,GuideFigure.FEMALE to R.string.guide_figure_female).forEach {(figure,label) ->
                Row(Modifier.fillMaxWidth().heightIn(min=56.dp).selectable(shown==figure,role=Role.RadioButton) {choose(figure)},
                    verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)) {
                    RadioButton(shown==figure,null)
                    Surface(shape=MaterialTheme.shapes.small,color=MaterialTheme.colorScheme.surfaceContainer) {
                        Canvas(Modifier.size(72.dp)) {drawFigurePreview(figure)}
                    }
                    Text(stringResource(label),style=MaterialTheme.typography.titleSmall,modifier=Modifier.weight(1f))
                }
            }
        }
    }
}
