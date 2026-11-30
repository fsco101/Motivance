package com.motivance.domain

import org.junit.Assert.assertEquals
import org.junit.Test

/** #180: which demonstration an exercise shows, the same cases as the web's source.test.ts. */
class DemoSourceTest {
    @Test fun noVideoShowsTheAnimationWithNothingToChoose() {
        assertEquals(DemoShown(DemoChoice.ANIMATION,false,false),demoSource(false,null,true))
        assertEquals(DemoShown(DemoChoice.ANIMATION,false,false),demoSource(false,DemoChoice.VIDEO,true))
    }
    @Test fun aNewVideoShowsFirstAndOffersTheChoice() {assertEquals(DemoShown(DemoChoice.VIDEO,true,false),demoSource(true,null,true))}
    @Test fun thePatientsChoiceForTheExerciseIsKept() {
        assertEquals(DemoShown(DemoChoice.ANIMATION,true,false),demoSource(true,DemoChoice.ANIMATION,true))
        assertEquals(DemoShown(DemoChoice.VIDEO,true,false),demoSource(true,DemoChoice.VIDEO,true))
    }
    @Test fun aVideoThatCannotPlayGivesWayToTheAnimationAndSaysWhy() {
        assertEquals(DemoShown(DemoChoice.ANIMATION,true,true),demoSource(true,DemoChoice.VIDEO,false))
        assertEquals(DemoShown(DemoChoice.ANIMATION,true,false),demoSource(true,DemoChoice.ANIMATION,false))
    }
}
