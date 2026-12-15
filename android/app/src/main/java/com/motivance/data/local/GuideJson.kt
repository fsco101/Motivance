package com.motivance.data.local

import com.motivance.domain.*
import org.json.JSONArray
import org.json.JSONObject

/** Reads assets/guide/guide.json, the same file the web has (scripts/check_guide.py). Answers for the web alone are left out. */
object GuideJson {
    const val ASSET="guide/guide.json"

    fun read(text:String):GuideContent {
        val j=JSONObject(text)
        val places=j.getJSONObject("places"); val starters=j.getJSONObject("starters")
        return GuideContent(j.getJSONArray("ignore").texts().toSet(),j.getJSONArray("health").texts().toSet(),j.getJSONArray("greetings").texts().toSet(),j.getJSONArray("thanks").texts().toSet(),
            roles(places) {role -> places.getJSONArray(role).objects().map {GuidePlace(it.getString("id"),it.both(),if(it.isNull("android")) null else it.getString("android"))}},
            roles(starters) {role -> starters.getJSONArray(role).texts()},
            j.getJSONArray("topics").objects().filter {it.getString("app")!="web"}.map(::topic))
    }

    private fun topic(j:JSONObject):GuideTopic {
        val steps=j.getJSONObject("steps")
        return GuideTopic(j.getString("id"),j.getJSONArray("roles").texts().mapNotNull(UserRole::of).toSet(),if(j.isNull("place")) null else j.getString("place"),
            j.getJSONObject("title").both(),steps.getJSONArray("en").texts().zip(steps.getJSONArray("fil").texts()) {en,fil -> GuideText(en,fil)},j.getString("keywords"))
    }
    private fun <T> roles(j:JSONObject,value:(String)->T)=j.keys().asSequence().mapNotNull {name -> UserRole.of(name)?.let {it to value(name)}}.toMap()
    private fun JSONObject.both()=GuideText(getString("en"),getString("fil"))
    private fun JSONArray.texts()=List(length(),::getString)
    private fun JSONArray.objects()=List(length(),::getJSONObject)
}
