package com.motivance.feature.exercise

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import com.motivance.R
import com.motivance.designsystem.ActionButton
import com.motivance.designsystem.ClinicalCard
import com.motivance.designsystem.PageHeader

/**
 * The three things a patient confirms before a prescribed exercise (#181), the same as web/src/features/exercise/safety.ts.
 * The wording makes no clinical claim: the patient says how they are, and the app never says what is safe.
 */
enum class SafetyItem(@StringRes val label:Int) {
    SLEEP(R.string.safety_sleep),HELPER(R.string.safety_helper),BLOOD_PRESSURE(R.string.safety_blood_pressure)
}

sealed interface SafetyStep {
    data object Start:SafetyStep
    /** [unchecked] in the order they are asked. */
    data class Warn(val unchecked:List<SafetyItem>):SafetyStep
}

object SafetyChecks {
    fun proceed(checked:Set<SafetyItem>):SafetyStep {
        val unchecked=SafetyItem.entries.filterNot(checked::contains)
        return if(unchecked.isEmpty()) SafetyStep.Start else SafetyStep.Warn(unchecked)
    }
}

/**
 * "Before you start", ahead of the camera setup. Continue with everything checked starts; with anything unchecked it shows a
 * warning recommending rest or contacting the therapist, and the patient may still continue (the owner's starting point).
 * [message] is null when the patient cannot message their therapist, and the option is then not shown.
 */
@Composable fun BeforeYouStart(ready:()->Unit,rest:()->Unit,message:(()->Unit)?) {
    // A bit per item, so a rotation keeps what was ticked.
    var ticked by rememberSaveable {mutableIntStateOf(0)}
    var warned by rememberSaveable {mutableStateOf(false)}
    val checked=SafetyItem.entries.filter {ticked and (1 shl it.ordinal)!=0}.toSet()
    val step=SafetyChecks.proceed(checked)
    PageHeader(R.string.safety_title,R.string.safety_subtitle)
    ClinicalCard {
        SafetyItem.entries.forEach {item ->
            val on=item in checked
            Row(Modifier.fillMaxWidth().heightIn(min=56.dp)
                .toggleable(on,role=Role.Checkbox) {ticked=ticked xor (1 shl item.ordinal)},
                verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)) {
                Checkbox(on,null)
                Text(stringResource(item.label),style=MaterialTheme.typography.bodyLarge,modifier=Modifier.weight(1f))
            }
        }
    }
    if(warned && step is SafetyStep.Warn) SafetyWarning(step.unchecked,rest,message,ready)
    else ActionButton(R.string.safety_continue,{if(step==SafetyStep.Start) ready() else warned=true})
}

@Composable private fun SafetyWarning(unchecked:List<SafetyItem>,rest:()->Unit,message:(()->Unit)?,anyway:()->Unit) {
    ClinicalCard(accent=MaterialTheme.colorScheme.error) {
        Column(Modifier.semantics(mergeDescendants=true) {liveRegion=LiveRegionMode.Polite},verticalArrangement=Arrangement.spacedBy(8.dp)) {
            Text(stringResource(R.string.safety_warning_title),style=MaterialTheme.typography.titleLarge,modifier=Modifier.semantics {heading()})
            Text(stringResource(R.string.safety_warning_detail),style=MaterialTheme.typography.bodyLarge)
            Text(stringResource(R.string.safety_warning_unchecked),style=MaterialTheme.typography.titleSmall)
            unchecked.forEach {Text("• "+stringResource(it.label),style=MaterialTheme.typography.bodyMedium,color=MaterialTheme.colorScheme.onSurfaceVariant)}
        }
        ActionButton(R.string.safety_rest,rest)
        if(message!=null) ActionButton(R.string.safety_message,message,outlined=true)
        TextButton(anyway,Modifier.fillMaxWidth().heightIn(min=48.dp)) {Text(stringResource(R.string.safety_continue_anyway))}
    }
}
