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

/** A copy of each account's choice on the phone, so the right model shows offline. */
interface GuideFigureCache {
    fun read(owner:String):GuideFigure?
    fun write(owner:String,figure:GuideFigure?)
}

class PhoneGuideFigureCache @Inject constructor(@ApplicationContext context:Context):GuideFigureCache {
    private val prefs=context.getSharedPreferences("guide_figure",Context.MODE_PRIVATE)
    override fun read(owner:String)=GuideFigure.of(prefs.getString(owner,null))
    override fun write(owner:String,figure:GuideFigure?) {prefs.edit().apply {if(figure==null) remove(owner) else putString(owner,figure.wire)}.apply()}
}

data class GuideFigureState(val owner:String?=null,val chosen:GuideFigure?=null) {
    /** Until the patient chooses, the original drawing: the male model. */
    val shown get()=chosen ?: GuideFigure.MALE
}

/**
 * The patient's choice of demonstration model (#179), kept on the account so the web matches, and on the phone so it works
 * offline. A save that fails goes back to what was there, and says so.
 */
@HiltViewModel class GuideFigureViewModel @Inject constructor(private val repository:PreferenceRepository,private val cache:GuideFigureCache,
    private val toasts:Toaster):ViewModel() {
    private val mutable=MutableStateFlow(GuideFigureState())
    val state=mutable.asStateFlow()

    fun configure(owner:String?) {
        if(owner==mutable.value.owner) return
        mutable.value=GuideFigureState(owner,owner?.let(cache::read))
        if(owner==null) return
        viewModelScope.launch {
            try {
                val stored=repository.loadGuideFigure()
                if(mutable.value.owner==owner) {cache.write(owner,stored); mutable.update {it.copy(chosen=stored)}}
            } catch(e:CancellationException) {throw e} catch(_:Exception) {}
        }
    }

    fun choose(figure:GuideFigure) {
        val owner=mutable.value.owner ?: return
        val before=mutable.value.chosen
        if(before==figure) return
        mutable.update {it.copy(chosen=figure)}; cache.write(owner,figure)
        viewModelScope.launch {
            try {repository.saveGuideFigure(figure); toasts.show(R.string.guide_figure_saved)}
            catch(e:CancellationException) {throw e}
            catch(_:Exception) {
                if(mutable.value.owner==owner) {cache.write(owner,before); mutable.update {it.copy(chosen=before)}}
                toasts.show(R.string.guide_figure_failed,ToastTone.ERROR)
            }
        }
    }
}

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
