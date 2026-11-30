package com.motivance.feature.exercise

import org.junit.Assert.assertEquals
import org.junit.Test

/** #181: the three items before a prescribed exercise, the same cases as the web's safety.test.ts. */
class SafetyCheckTest {
    private val all=SafetyItem.entries.toSet()

    @Test fun asksTheThreeItemsInOrder() {
        assertEquals(listOf(SafetyItem.SLEEP,SafetyItem.HELPER,SafetyItem.BLOOD_PRESSURE),SafetyItem.entries)
    }

    @Test fun allThreeCheckedStartsAtOnce() {assertEquals(SafetyStep.Start,SafetyChecks.proceed(all))}

    @Test fun eachUncheckedItemAloneShowsTheWarningNamingIt() {
        SafetyItem.entries.forEach {item -> assertEquals(SafetyStep.Warn(listOf(item)),SafetyChecks.proceed(all-item))}
    }

    @Test fun nothingCheckedNamesAllThreeInTheirOrder() {
        assertEquals(SafetyStep.Warn(SafetyItem.entries),SafetyChecks.proceed(emptySet()))
    }
}
