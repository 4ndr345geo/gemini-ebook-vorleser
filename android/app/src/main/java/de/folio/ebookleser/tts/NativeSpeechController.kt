package de.folio.ebookleser.tts

import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import de.folio.ebookleser.model.BlockType
import de.folio.ebookleser.model.Chapter
import java.util.Locale

data class TtsVoiceOption(
    val id: String,
    val label: String,
    val langTag: String,
    val voice: Voice,
)

class NativeSpeechController(context: Context) : TextToSpeech.OnInitListener {
    private val appContext = context.applicationContext
    private val mainHandler = Handler(Looper.getMainLooper())
    private var tts: TextToSpeech? = null
    private var isInitialized = false

    var isReady by mutableStateOf(false)
        private set
    var voices by mutableStateOf<List<TtsVoiceOption>>(emptyList())
        private set
    var isPlaying by mutableStateOf(false)
        private set
    var isPaused by mutableStateOf(false)
        private set
    var isTestingVoice by mutableStateOf(false)
        private set
    var activeBlockIndex by mutableStateOf<Int?>(null)
        private set
    var currentSpeakableIndex by mutableIntStateOf(0)
        private set
    var totalSpeakableCount by mutableIntStateOf(0)
        private set
    var remainingTimerSeconds by mutableStateOf<Int?>(null)
        private set
    var errorMessage by mutableStateOf<String?>(null)
        private set

    private var speakableItems: List<Pair<Int, String>> = emptyList()
    private var activeChunks: List<String> = emptyList()
    private var currentItemCursor = 0
    private var currentChunkCursor = 0
    private var activeSessionId = 0L

    private var activeRate = 1.0f
    private var activePitch = 1.0f
    private var activeVoiceName = ""
    private var activeLanguageHint = "Deutsch"
    private var onChapterFinishedCallback: (() -> Unit)? = null

    private val timerRunnable = object : Runnable {
        override fun run() {
            if (!isPlaying || isPaused) return
            val rem = remainingTimerSeconds ?: return
            if (rem <= 1) {
                remainingTimerSeconds = 0
                stop()
            } else {
                remainingTimerSeconds = rem - 1
                mainHandler.postDelayed(this, 1000L)
            }
        }
    }

    init {
        initEngine()
    }

    private fun initEngine() {
        runCatching {
            tts = TextToSpeech(appContext, this).apply {
                setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build()
                )
            }
        }.onFailure {
            errorMessage = "Android-Sprachdienst konnte nicht gestartet werden."
        }
    }

    override fun onInit(status: Int) {
        mainHandler.post {
            if (status == TextToSpeech.SUCCESS) {
                isInitialized = true
                isReady = true
                errorMessage = null
                attachProgressListener()
                refreshVoices()
            } else {
                isInitialized = false
                isReady = false
                errorMessage = "Keine Android-Sprachausgabe verfügbar. Bitte Text-in-Sprache in den Android-Einstellungen aktivieren."
            }
        }
    }

    private fun attachProgressListener() {
        tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) = Unit

            override fun onDone(utteranceId: String?) {
                mainHandler.post {
                    handleUtteranceCompleted(utteranceId)
                }
            }

            @Deprecated("Deprecated in Java")
            override fun onError(utteranceId: String?) {
                mainHandler.post {
                    handleUtteranceFailed(utteranceId)
                }
            }

            override fun onError(utteranceId: String?, errorCode: Int) {
                mainHandler.post {
                    handleUtteranceFailed(utteranceId)
                }
            }
        })
    }

    fun refreshVoices() {
        val engine = tts ?: return
        if (!isInitialized) return
        val rawVoices = runCatching { engine.voices?.toList().orEmpty() }.getOrDefault(emptyList())
        val counts = rawVoices.groupingBy {
            "${it.locale.displayLanguage} ${it.locale.displayCountry}".trim()
        }.eachCount()

        val mapped = rawVoices.map { voice ->
            val locale = voice.locale ?: Locale.GERMAN
            val base = "${locale.displayLanguage} ${locale.displayCountry}".trim()
                .ifBlank { locale.toLanguageTag() }
            val duplicate = (counts[base] ?: 0) > 1
            val suffix = voice.name
                .substringAfter("-x-", "")
                .replace("-local", "")
                .replace("-network", "")
                .take(8)
            val mode = if (voice.isNetworkConnectionRequired) "Online" else "Lokal"
            val label = if (duplicate && suffix.isNotBlank()) {
                "$base · $suffix · $mode"
            } else {
                "$base · $mode"
            }
            TtsVoiceOption(
                id = voice.name,
                label = label,
                langTag = locale.toLanguageTag(),
                voice = voice,
            )
        }.sortedWith(
            compareBy<TtsVoiceOption> { !it.langTag.lowercase().startsWith("de") }
                .thenBy { it.label }
        )
        voices = mapped
    }

    fun bindChapter(
        chapter: Chapter,
        bookLanguage: String,
        onChapterFinished: () -> Unit,
    ) {
        activeLanguageHint = bookLanguage
        onChapterFinishedCallback = onChapterFinished
        speakableItems = chapter.blocks.mapIndexedNotNull { idx, block ->
            if (block.type == BlockType.SEPARATOR) null
            else block.text.trim().takeIf { it.isNotEmpty() }?.let { idx to it }
        }
        totalSpeakableCount = speakableItems.size

        val wasActivelyPlaying = isPlaying && !isPaused
        currentItemCursor = 0
        currentChunkCursor = 0
        currentSpeakableIndex = 0
        if (wasActivelyPlaying) {
            speakCurrentPosition()
        }
    }

    fun updateParameters(
        voiceName: String,
        rate: Float,
        pitch: Float,
        durationMinutes: Int,
        resetTimer: Boolean = false,
    ) {
        activeVoiceName = voiceName
        activeRate = rate.coerceIn(0.6f, 2.0f)
        activePitch = pitch.coerceIn(0.6f, 1.5f)
        if (resetTimer || remainingTimerSeconds == null) {
            remainingTimerSeconds = if (durationMinutes > 0) durationMinutes * 60 else null
        }
        if (isPlaying && !isPaused) {
            speakCurrentPosition()
        }
    }

    fun setSleepTimerMinutes(minutes: Int) {
        remainingTimerSeconds = if (minutes > 0) minutes * 60 else null
        mainHandler.removeCallbacks(timerRunnable)
        if (isPlaying && !isPaused && remainingTimerSeconds != null) {
            mainHandler.postDelayed(timerRunnable, 1000L)
        }
    }

    fun togglePlayPause() {
        if (!isPlaying) {
            if (remainingTimerSeconds == 0) {
                remainingTimerSeconds = null
            }
            if (speakableItems.isEmpty()) return
            isPlaying = true
            isPaused = false
            isTestingVoice = false
            errorMessage = null
            if (remainingTimerSeconds != null) {
                mainHandler.removeCallbacks(timerRunnable)
                mainHandler.postDelayed(timerRunnable, 1000L)
            }
            speakCurrentPosition()
        } else if (isPaused) {
            isPaused = false
            errorMessage = null
            if (remainingTimerSeconds != null) {
                mainHandler.removeCallbacks(timerRunnable)
                mainHandler.postDelayed(timerRunnable, 1000L)
            }
            speakCurrentPosition()
        } else {
            activeSessionId++
            isPaused = true
            mainHandler.removeCallbacks(timerRunnable)
            tts?.stop()
        }
    }

    fun jumpToSpeakable(index: Int) {
        if (speakableItems.isEmpty()) return
        currentItemCursor = index.coerceIn(0, speakableItems.lastIndex)
        currentChunkCursor = 0
        currentSpeakableIndex = currentItemCursor
        if (!isPlaying) {
            isPlaying = true
        }
        isPaused = false
        isTestingVoice = false
        speakCurrentPosition()
    }

    fun jumpToBlock(blockIndex: Int) {
        if (speakableItems.isEmpty()) return
        val speakableIdx = speakableItems.indexOfFirst { it.first >= blockIndex }
            .let { if (it >= 0) it else speakableItems.lastIndex }
        jumpToSpeakable(speakableIdx)
    }

    fun testVoice(voiceName: String, rate: Float, pitch: Float) {
        val engine = tts
        if (engine == null || !isInitialized) {
            errorMessage = "Sprachdienst wird noch geladen. Bitte einen Moment warten."
            return
        }
        activeVoiceName = voiceName
        activeRate = rate.coerceIn(0.6f, 2.0f)
        activePitch = pitch.coerceIn(0.6f, 1.5f)
        activeSessionId++
        val session = activeSessionId

        isPlaying = false
        isPaused = false
        isTestingVoice = true
        activeBlockIndex = null
        errorMessage = null
        mainHandler.removeCallbacks(timerRunnable)

        val chosenVoice = resolveVoice()
        val sample = if (chosenVoice?.langTag?.lowercase()?.startsWith("en") == true) {
            "Hello, this is your reading voice in Folio."
        } else {
            "Hallo, dies ist eine Leseprobe aus Folio."
        }

        applyEngineParams(engine, chosenVoice)
        val utteranceId = "test-$session"
        val params = Bundle().apply {
            putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f)
        }
        val res = engine.speak(sample, TextToSpeech.QUEUE_FLUSH, params, utteranceId)
        if (res == TextToSpeech.ERROR) {
            isTestingVoice = false
            errorMessage = "Die ausgewählte Stimme konnte nicht abgespielt werden."
        }
    }

    fun stop() {
        activeSessionId++
        mainHandler.removeCallbacks(timerRunnable)
        runCatching { tts?.stop() }
        isPlaying = false
        isPaused = false
        isTestingVoice = false
        activeBlockIndex = null
    }

    fun openSystemTtsInstall() {
        val checkIntent = Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        runCatching {
            appContext.startActivity(checkIntent)
        }.onFailure {
            val settingsIntent = Intent("com.android.settings.TTS_SETTINGS").apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            runCatching { appContext.startActivity(settingsIntent) }
        }
    }

    fun shutdown() {
        stop()
        runCatching { tts?.shutdown() }
        tts = null
    }

    private fun resolveVoice(): TtsVoiceOption? {
        if (voices.isEmpty()) return null
        if (activeVoiceName.isNotBlank()) {
            voices.firstOrNull { it.id == activeVoiceName }?.let { return it }
        }
        val prefix = if (activeLanguageHint.lowercase().contains("engl")) "en" else "de"
        return voices.firstOrNull { it.langTag.lowercase().startsWith(prefix) } ?: voices.first()
    }

    private fun applyEngineParams(engine: TextToSpeech, voiceOption: TtsVoiceOption?) {
        engine.setSpeechRate(activeRate)
        engine.setPitch(activePitch)
        if (voiceOption != null) {
            engine.voice = voiceOption.voice
        } else {
            val locale = if (activeLanguageHint.lowercase().contains("engl")) Locale.US else Locale.GERMANY
            val availability = engine.isLanguageAvailable(locale)
            if (availability >= TextToSpeech.LANG_AVAILABLE) {
                engine.language = locale
            } else {
                engine.language = Locale.getDefault()
            }
        }
    }

    private fun speakCurrentPosition() {
        val engine = tts
        if (engine == null || !isInitialized) {
            errorMessage = "Sprachdienst ist noch nicht bereit."
            isPlaying = false
            return
        }
        if (currentItemCursor >= speakableItems.size) {
            onChapterFinishedCallback?.invoke()
            return
        }

        val (blockIdx, fullText) = speakableItems[currentItemCursor]
        activeChunks = splitIntoChunks(fullText)
        if (activeChunks.isEmpty()) {
            currentItemCursor++
            currentChunkCursor = 0
            speakCurrentPosition()
            return
        }
        if (currentChunkCursor >= activeChunks.size) {
            currentChunkCursor = 0
        }

        currentSpeakableIndex = currentItemCursor
        activeBlockIndex = blockIdx
        activeSessionId++
        val session = activeSessionId

        val voiceOption = resolveVoice()
        applyEngineParams(engine, voiceOption)

        val utteranceId = "play-$session-$currentItemCursor-$currentChunkCursor"
        val params = Bundle().apply {
            putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f)
        }
        val result = engine.speak(activeChunks[currentChunkCursor], TextToSpeech.QUEUE_FLUSH, params, utteranceId)
        if (result == TextToSpeech.ERROR) {
            isPlaying = false
            isPaused = false
            errorMessage = "Die Sprachausgabe konnte nicht gestartet werden. Bitte Sprachdaten in Android prüfen."
        }
    }

    private fun handleUtteranceCompleted(utteranceId: String?) {
        if (utteranceId == null) return
        if (utteranceId.startsWith("test-")) {
            val idSession = utteranceId.removePrefix("test-").toLongOrNull()
            if (idSession == activeSessionId) {
                isTestingVoice = false
            }
            return
        }

        if (!isPlaying || isPaused) return
        val expectedPrefix = "play-$activeSessionId-"
        if (!utteranceId.startsWith(expectedPrefix)) return

        if (currentChunkCursor + 1 < activeChunks.size) {
            currentChunkCursor++
            speakCurrentPosition()
        } else if (currentItemCursor + 1 < speakableItems.size) {
            currentItemCursor++
            currentChunkCursor = 0
            speakCurrentPosition()
        } else {
            currentItemCursor = 0
            currentChunkCursor = 0
            if (onChapterFinishedCallback != null) {
                onChapterFinishedCallback?.invoke()
            } else {
                stop()
            }
        }
    }

    private fun handleUtteranceFailed(utteranceId: String?) {
        if (utteranceId?.startsWith("test-") == true) {
            isTestingVoice = false
            errorMessage = "Stimme konnte auf diesem Gerät nicht wiedergegeben werden."
            return
        }
        if (utteranceId?.startsWith("play-$activeSessionId-") == true) {
            isPlaying = false
            isPaused = false
            errorMessage = "Fehler bei der Sprachausgabe. Bitte andere Stimme wählen oder Android-TTS prüfen."
        }
    }

    private fun splitIntoChunks(text: String, maxLen: Int = 220): List<String> {
        val clean = text.replace(Regex("\\s+"), " ").trim()
        if (clean.length <= maxLen) return if (clean.isEmpty()) emptyList() else listOf(clean)

        val sentences = Regex("[^.!?;:]+[.!?;:]*\\s*").findAll(clean).map { it.value.trim() }.toList()
        val result = mutableListOf<String>()
        var buf = StringBuilder()

        for (part in sentences) {
            if (part.isEmpty()) continue
            if (part.length > maxLen) {
                if (buf.isNotEmpty()) {
                    result.add(buf.toString())
                    buf = StringBuilder()
                }
                var wordBuf = StringBuilder()
                for (word in part.split(' ')) {
                    if (wordBuf.length + word.length + 1 > maxLen && wordBuf.isNotEmpty()) {
                        result.add(wordBuf.toString())
                        wordBuf = StringBuilder(word)
                    } else {
                        if (wordBuf.isNotEmpty()) wordBuf.append(' ')
                        wordBuf.append(word)
                    }
                }
                if (wordBuf.isNotEmpty()) result.add(wordBuf.toString())
                continue
            }

            if (buf.length + part.length + 1 > maxLen && buf.isNotEmpty()) {
                result.add(buf.toString())
                buf = StringBuilder(part)
            } else {
                if (buf.isNotEmpty()) buf.append(' ')
                buf.append(part)
            }
        }
        if (buf.isNotEmpty()) result.add(buf.toString())
        return result
    }
}
