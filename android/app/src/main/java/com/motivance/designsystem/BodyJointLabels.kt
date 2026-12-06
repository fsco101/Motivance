package com.motivance.designsystem

import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.stringResource
import com.motivance.R
import com.motivance.domain.BodyJoint
import com.motivance.domain.CatalogueExercise
import com.motivance.domain.ExerciseKind
import com.motivance.domain.ExerciseRules

internal fun BodyJoint.label()=when(this) {
    BodyJoint.SHOULDER -> R.string.skeleton_shoulder
    BodyJoint.ELBOW -> R.string.skeleton_elbow
    BodyJoint.WRIST -> R.string.skeleton_wrist
    BodyJoint.HIP -> R.string.skeleton_hip
    BodyJoint.KNEE -> R.string.skeleton_knee
    BodyJoint.ANKLE -> R.string.skeleton_ankle
    BodyJoint.NECK -> R.string.skeleton_neck
}

/** Where this joint's measurement starts, so a therapist can choose sensible target angles. */
internal fun BodyJoint.zeroHint()=when(this) {
    BodyJoint.SHOULDER -> R.string.custom_zero_side
    BodyJoint.ANKLE -> R.string.custom_zero_ankle
    else -> R.string.custom_zero_straight
}

@Composable internal fun ExerciseRules.displayName():String=when(kind) {
    ExerciseKind.ELBOW_FLEXION -> stringResource(R.string.elbow_flexion)
    ExerciseKind.SHOULDER_ABDUCTION -> stringResource(R.string.shoulder_abduction)
    ExerciseKind.CUSTOM -> ownName(appInFilipino())
}

/** The name a joint-angle exercise carries: a built-in one's Filipino name in Filipino, otherwise the name it was given. */
internal fun ExerciseRules.ownName(filipino:Boolean)=exerciseNameFil?.takeIf {filipino && it.isNotBlank()} ?: exerciseName.orEmpty()

/** A catalogue exercise's name in the app's language: a built-in one's Filipino name in Filipino. */
internal fun CatalogueExercise.ownName(filipino:Boolean)=nameFil.takeIf {filipino && it.isNotBlank()} ?: name
@Composable internal fun CatalogueExercise.displayName()=ownName(appInFilipino())

/** Whether the app is showing Filipino, as the language picker sets it. */
@Composable internal fun appInFilipino()=LocalConfiguration.current.locales[0].language.let {it=="fil" || it=="tl"}
