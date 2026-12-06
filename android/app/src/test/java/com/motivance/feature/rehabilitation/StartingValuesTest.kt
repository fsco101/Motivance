package com.motivance.feature.rehabilitation

import com.motivance.domain.*
import org.junit.Assert.*
import org.junit.Test

/** The same cases as the web's startingValues.test.ts. */
class StartingValuesTest {
    private val preset=CatalogueExercise("v20","Seated chin to chest","joint-angle-v1","","e20",custom=false,joint=BodyJoint.NECK,
        suggested=SuggestedTargets(15.0,30.0,5,2000,15.0,1000,30000),limitedReading=true,guideView=GuideView.SIDE)

    @Test fun fillsANewAssignmentFromTheSuggestion() {
        assertEquals(StartingFields("15","30","5","1","30","2","15"),startingFields(preset,editing=false))
    }

    @Test fun keepsSavedValuesWhenEditing() {
        assertNull(startingFields(preset,editing=true))
    }

    @Test fun leavesTheFormAloneWithoutASuggestion() {
        assertNull(startingFields(preset.copy(suggested=null),editing=false))
        assertNull(startingFields(null,editing=false))
    }
}
