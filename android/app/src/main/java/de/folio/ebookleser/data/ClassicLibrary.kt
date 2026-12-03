package de.folio.ebookleser.data

import de.folio.ebookleser.model.BlockType
import de.folio.ebookleser.model.Book
import de.folio.ebookleser.model.BookBlock
import de.folio.ebookleser.model.BookFormat
import de.folio.ebookleser.model.Chapter

object ClassicLibrary {
    private fun p(text: String) = BookBlock(BlockType.PARAGRAPH, text)
    private fun q(text: String) = BookBlock(BlockType.QUOTE, text, italic = true)
    private fun sub(text: String) = BookBlock(BlockType.SUBHEADING, text)
    private fun sep() = BookBlock(BlockType.SEPARATOR, "* * *")

    private fun buildChapter(
        id: String,
        title: String,
        subtitle: String?,
        blocks: List<BookBlock>,
    ): Chapter {
        val wordCount = blocks.sumOf { block ->
            block.text.trim().split(Regex("\\s+")).count { it.isNotEmpty() }
        }
        return Chapter(
            id = id,
            title = title,
            subtitle = subtitle,
            blocks = blocks,
            wordCount = wordCount,
        )
    }

    fun createPreloadedBooks(): List<Book> {
        val now = System.currentTimeMillis()

        val book1Chapters = listOf(
            buildChapter(
                "ch-1",
                "Erstes Kapitel: Das Morgenlicht im Dielenflur",
                "Prag, Herbst 1918",
                listOf(
                    p("Wenn das erste Licht über die Schieferdächer der Altstadt fiel, zerlegte das hohe Kastenfenster den Raum in schmale Rechtecke aus Staub und blassem Gold. Jakob Krenn lag dann schon längst wach, ohne sich zu rühren, und beobachtete, wie das Schattenkreuz des Rahmens langsam von der Schwelle bis an den Fuß des alten Eichenstuhls wanderte."),
                    p("Seit drei Wochen hatte er seine Anstellung im Katasteramt ruhen lassen. Auf dem Tisch neben der Tür stapelten sich die ungeöffneten Mappen der Vorstadtvermessung, beschwert von einem gläsernen Briefbeschwerer, in dessen Innerem eine winzige Luftblase wie ein angehaltener Atemzug hing. Niemand hatte geklopft, seit der Regen eingesetzt hatte."),
                    p("Das Zimmer selbst schien über Nacht größer geworden zu sein, als hätte das Schweigen die Wände um einige Zoll zurückgeschoben. Jeder Knack im Gebälk, jeder Schritt einer Nachbarin im Treppenhaus erreichte ihn mit einer sonderbaren Deutlichkeit, wie durch gespannte Pergamenthaut."),
                    q("„Wer lange genug stillhält, merkt zuletzt, dass nicht die Welt sich beschleunigt, sondern nur unsere Ungeduld, ihr vorauszueilen.“"),
                    p("Gegen neun Uhr erhob sich Jakob, trat ans Fenster und öffnete den inneren Flügel. Kalte Luft, gemischt mit dem Geruch nasser Kohle und frischer Druckerschwärze aus der nahegelegenen Setzerei, drang herein. Unten auf dem Hof spannte die Hausmeisterin eine Leine zwischen zwei gusseisernen Pfosten, während ein Bäckerjunge mit klapperndem Korb über das feuchte Kopfsteinpflaster lief."),
                    p("Auf der Sitzfläche des Stuhls lag noch der dünne Leinenrock vom Vortag, als hätte jemand ihn in Eile abgestreift und vergessen mitzunehmen. Jakob strich über das trockene Gewebe, fand in der inneren Tasche einen gefalteten Fahrschein nach Pilsen und legte ihn behutsam neben das Tintenfass."),
                )
            ),
            buildChapter(
                "ch-2",
                "Zweites Kapitel: Die Vermessung der Stille",
                "Aus den Heften des Schreibers",
                listOf(
                    p("Am Nachmittag begann er, den Grundriss des eigenen Zimmers in ein kleines kariertes Notizbuch zu übertragen. Was auf den amtlichen Blättern bloß als nüchternes Rechteck von vier mal fünf Metern erschien, verwandelte sich unter seinem Bleistift in eine Landschaft aus Übergängen: die abgeschrägte Fensternische, die leicht gesenkte Diele vor dem Ofen, die dunkle Fuge, an der früher einmal eine Wanduhr gehangen haben musste."),
                    sub("Notiz über das Licht"),
                    p("Zwischen vierzehn und sechzehn Uhr zieht die Sonne eine scharfe Diagonale über die Maserung des Holzes. Merkwürdig ist dabei nicht die Helligkeit selbst, sondern das leise Knistern, mit dem das trockene Harz auf die Wärme antwortet. Ein Zimmer lebt nicht durch seine Möbel, sondern durch die Stunden, die über seinen Boden streichen."),
                    p("Gegen Abend kam der Hauswirt, Herr Procházka, mit einer kleinen Ölkanne herauf, weil das Schloss der Flurtür seit Tagen schwergängig war. Er fragte nicht nach dem Amt und nicht nach den Briefen, sondern betrachtete nur einen Augenblick die Zeichnung auf dem Tisch."),
                    p("„Sie messen falsch, Herr Krenn“, sagte er ruhig und wischte den Messingriegel mit einem Lappen ab. „Sie rechnen die Wandstärke nicht mit. In alten Häusern gehören die Mauern zur Hälfte dem Nachbarn und zur Hälfte der Vergangenheit.“"),
                    sep(),
                    p("Nachdem der Wirt gegangen war, stand Jakob lange in der offenen Tür und lauschte in das gedämpfte Stimmengewirr des Hofes hinab. Von unten klang ein Klavier herauf, stockend, immer wieder denselben Takt wiederholend, bis endlich der Übergang in die nächste Tonart gelang."),
                )
            ),
            buildChapter(
                "ch-3",
                "Drittes Kapitel: Aufbruch vor dem Regen",
                "Abschied vom dritten Stock",
                listOf(
                    p("In der Nacht vor seiner Abreise packte er weder die Vermessungsakten noch die schweren Bücher ein. Nur das karierte Heft, den gläsernen Briefbeschwerer und zwei Hemden legte er in den ledernen Handkoffer. Als er den Riegel zum letzten Mal drehte, glitt das Metall ohne jeden Widerstand in die Schließplatte."),
                    p("Auf dem Bahnsteig wehte ein früher Morgenwind die ersten gelben Lindenblätter über die Gleise. Jakob setzte sich an ein Fenster auf der Schattenseite des Abteils, lehnte den Kopf an das kühle Holz und sah zu, wie die hohen Fensterfronten der Vorstadt langsam hinter den Gärten verschwanden."),
                    p("Erst als der Zug die Brücke über den Fluss überquerte, schlug er sein Heft noch einmal auf und schrieb unter die letzte Skizze ein einziges Datum, ohne Ort und ohne Zusatz, bevor er die Seiten für immer schloss."),
                )
            ),
        )

        val book2Chapters = listOf(
            buildChapter(
                "ch-1",
                "Erster Teil: Zwischen Watt und Deichkrone",
                "Nordfriesland, Oktober 1884",
                listOf(
                    p("Wenn im späten Oktober der Westwind über das Vorland fegt, verliert die Grenze zwischen Himmel und Wasser ihre Kontur. Nur der lange grasbewachsene Rücken des Außendeichs zieht noch eine dunkle Linie durch das Grau, und wer zu dieser Stunde oben reitet, spürt den Salzgeschmack des Schaums auf den Lippen, lange bevor die erste Welle gegen das Steinwerk schlägt."),
                    p("Hauke Thomsen kannte jede Senke und jede Spülrinne zwischen dem alten Koog und dem äußersten Schlickwatt. Seit seinem achtzehnten Jahr hatte er die Gezeitenbücher seines Vaters fortgeführt, mit ruhiger, steiler Handschrift, die selbst dann nicht zitterte, wenn draußen vor den Läden die Sturmglocke angeschlagen wurde."),
                    p("„Ein Deich ist kein Steinwall“, pflegte der alte Deichgraf zu sagen, wenn die jüngeren Knechte über die flache Böschung spotteten. „Er ist eine Antwort auf die Geduld des Meeres. Wer steil baut, fordert die Brandung heraus; wer sich neigt, lenkt ihre Kraft ins Leere.“"),
                    q("„Das Wasser vergisst keine Schwäche, auch nicht jene, die unter dem dichtesten Rasen verborgen liegt.“"),
                    p("An jenem Donnerstag nach Michaelis ritt Hauke auf seinem hellgrauen Wallach hinaus bis zur nördlichen Schleuse. Die Wolken hingen schwer und zerfasert über der Hallig; Möwen schossen quer gegen den Wind und ließen sich von den Böen rückwärts über das Schilf tragen. Am Fuß des Bollwerks hatte die Flut bereits den schmalen Treidelpfad überspült."),
                )
            ),
            buildChapter(
                "ch-2",
                "Zweiter Teil: Das Maß der Flut",
                "Protokoll einer Sturmnacht",
                listOf(
                    p("Gegen Mitternacht fiel der Luftdruck so rasch, dass selbst die erfahrensten Schiffer am Hafen die Laternen einzogen. In der Deichvogtei brannte nur noch eine einzige Messinglampe über dem langen Tisch, auf dem die Seekarten ausgebreitet lagen, beschwert mit eisernen Gewichten."),
                    sub("Die Wache am Siel"),
                    p("Alle halbe Stunde meldeten die Läufer den Wasserstand am Pegelpfahl. Um zwei Uhr erreichte die Springflut die Krone der alten Sommerdeiche; weißer Gischt flog wie nasser Schnee über die Grasnarbe hinweg in die Gräben des Binnenlandes. Dennoch hielt das neue Profil stand, das Hauke im Frühjahr hatte aufschütten lassen."),
                    p("Erst im Morgengrauen, als die erste Ebbe die Wassermassen langsam zurück in die Priele sog, riss die Wolkendecke über dem Horizont auf. Ein schmaler Streifen blassen Silbers lag über der aufgewühlten See, und längs des gesamten Deiches standen die Männer mit ihren Spaten stumm im nassen Gras."),
                    sep(),
                    p("Auf dem Rückweg ins Dorf trabte der Schimmel ruhig durch die Pfützen des Kammwegs. Hinter ihnen lag das Watt wieder wie eine weite, graue Schiefertafel, in die jede zurückweichende Welle ihre feine, vergängliche Schrift zog."),
                )
            ),
            buildChapter(
                "ch-3",
                "Dritter Teil: Rückkehr ins Sommerland",
                "Nachschrift aus der Chronik",
                listOf(
                    p("Im Mai darauf blühte der Klee auf der Außenseite so dicht, dass die Schafe kaum zu sehen waren, wenn sie zwischen den Pfählen weideten. Niemand sprach mehr von jener Nacht, außer wenn fremde Landmesser aus der Stadt kamen und nach den Markierungen an der steinernen Schleusenmauer fragten."),
                    p("Hauke aber trug noch im selben Herbst eine letzte Zahl in das ledergebundene Buch ein, stellte es zu den übrigen Jahrgängen auf das oberste Regal und überließ die Karten den Söhnen der Nachbarn."),
                )
            ),
        )

        val book3Chapters = listOf(
            buildChapter(
                "ch-1",
                "Erste Betrachtung: Die Sprache der Strömung",
                "Am Ufer bei Tagesanbruch",
                listOf(
                    p("Lange bevor die ersten Boote das Holz über den Kies ziehen, beginnt der Fluss zu sprechen. Es ist keine Stimme aus Worten, sondern ein vielstimmiges Murmeln aus Wirbeln, Schilfhalmen und dem langsamen Rollen runder Kiesel auf dem Grund. Wer am Ufer sitzt und versucht, einen einzigen Ton festzuhalten, verliert den Zusammenhang; erst wenn man aufhört zu wählen, öffnet sich das ganze Klangbild."),
                    p("Der alte Fährmann sagte mir einst, er habe in vierzig Jahren auf dem Wasser nichts anderes gelernt als das Warten. Nicht das ungeduldige Warten auf ein Ereignis, sondern jenes wache Verweilen, in dem man den Unterschied zwischen gestern und morgen für eine Weile vergisst."),
                    q("„Der Fluss ist zugleich an seinem Ursprung und an seiner Mündung; nur unsere Augen wandern Schritt für Schritt am Ufer entlang.“"),
                    p("Im Morgenlicht färbte sich das Wasser zunächst wie blasser Tee, dann nahm es das Gold der niedrigen Sonne auf, bis jedes einzelne Schilfblatt einen klaren Schatten auf die spiegelnde Fläche warf. Ein Eisvogel strich dicht über die Strömung hinweg, kaum eine Handbreit über dem Dunst."),
                )
            ),
            buildChapter(
                "ch-2",
                "Zweite Betrachtung: Vom Weglassen des Überflüssigen",
                "Gespräche am Steg",
                listOf(
                    p("Viele Reisende kommen mit schweren Fragen an die Überfahrt. Sie tragen Gedanken bei sich wie Steine in den Manteltaschen und hoffen, am anderen Ufer eine leichtere Antwort zu finden. Doch der Strom fragt nicht nach dem Gewicht der Vergangenheit; er trägt das kleine Ruderboot mit derselben Gelassenheit wie den entwurzelten Stamm."),
                    sub("Über die Geduld des Wassers"),
                    p("Wenn ein Felsen im Bett liegt, kämpft das Wasser nicht gegen den Stein an. Es teilt sich, umfließt ihn von beiden Seiten, schmiegt sich an jede Kante und findet hundert Schritte weiter wieder zu seiner eigenen Mitte zurück. Im Nachgeben liegt keine Niederlage, sondern die sicherste Form der Beharrlichkeit."),
                    p("Als die Sonne höher stieg, lichtete sich der Nebel über den Hügelketten am Horizont. Die Konturen der fernen Kiefern wurden scharf, und auf den Planken des Stegs trocknete der nächtliche Tau in kaum sichtbaren Ringen."),
                )
            ),
            buildChapter(
                "ch-3",
                "Dritte Betrachtung: Abendliches Schweigen",
                "Letzte Aufzeichnung",
                listOf(
                    p("Am Abend legte sich eine vollkommene Windstille über das Tal. Das Wasser spiegelte den ersten Stern so ruhig wider, als wäre der Fluss selbst zu Glas geworden. Nur das leise Plätschern am Bug des festgemachten Kahns erinnerte daran, dass alles unaufhörlich in Bewegung blieb."),
                    p("Wer das verstanden hat, braucht keine Eile mehr. Er legt das Ruder quer über die Duchten, hört noch einen Augenblick den Grillen im Ufergras zu und geht denselben schmalen Pfad zurück, den er am Morgen gekommen ist."),
                )
            ),
        )

        val book4Chapters = listOf(
            buildChapter(
                "ch-1",
                "Erster Brief: Über die Langsamkeit",
                "Florenz, im November 1911",
                listOf(
                    p("Lieber Freund, Sie fragen mich in Ihrem letzten Schreiben, wie man heute noch die Ruhe finden solle, ein langes Buch von der ersten bis zur letzten Seite ohne Unterbrechung aufzunehmen, wo doch jede Stunde neue Nachrichten, Telegramme und eilige Stimmen an unsere Türen trägt."),
                    p("Glauben Sie mir, dass diese Unruhe kein Makel unserer Zeit allein ist, sondern eine alte Versuchung des Geistes, der immer lieber blättert als verweilt. Ein gutes Buch verlangt von uns jedoch genau das Gegenteil: dass wir unsere eigene Geschwindigkeit ablegen und in das Maß eintreten, in dem der Satz einst geformt wurde."),
                    q("„Lesen heißt nicht, Gedanken einzusammeln wie Briefmarken, sondern einem fremden Atem für eine Stunde Raum im eigenen Zimmer zu geben.“"),
                    p("Legen Sie sich abends nur ein einziges Werk auf den Tisch. Schalten Sie die Nebenlichter aus und lassen Sie zu, dass manche Absätze Ihnen zunächst verschlossen bleiben. Was wir beim ersten Lesen nicht ganz durchdringen, arbeitet oft am längsten in uns nach."),
                )
            ),
            buildChapter(
                "ch-2",
                "Zweiter Brief: Vom Rand und den Notizen",
                "Basel, im Januar 1912",
                listOf(
                    p("Sie schreiben, Sie scheuten sich, mit dem Bleistift in Ihre Bände zu zeichnen, weil Ihnen das gedruckte Blatt wie ein unantastbares Denkmal erscheine. Ich möchte Ihnen das Gegenteil raten: Ein Buch, das man wirklich liebt, darf Spuren unserer Aufmerksamkeit tragen."),
                    sub("Die Kunst der Randbemerkung"),
                    p("Ein schmaler Strich am Rand, ein leises Fragezeichen neben einem kühnen Gedanken oder ein Datum auf dem Vorsatzblatt verwandelt das gedruckte Exemplar in ein persönliches Gespräch über die Jahre hinweg. Wenn Sie denselben Band nach zehn Jahren wieder aufschlagen, begegnen Sie nicht nur dem Autor, sondern auch dem Menschen, der Sie damals waren."),
                    p("Halten Sie Ihre Bemerkungen kurz, fast sparsam. Es genügt ein Wort am Rande, das wie ein kleiner Holzpfahl im Schnee den Weg zurück zu jenem Augenblick der Erkenntnis markiert."),
                )
            ),
            buildChapter(
                "ch-3",
                "Dritter Brief: Abschied vom Winter",
                "Engadin, im März 1912",
                listOf(
                    p("Hier oben taut der Schnee erst gegen Mittag an den Südhängen. Auf meinem Schreibtisch liegt das Bündel Ihrer Briefe neben einem einzelnen Zweig Olive, den mir eine Bekannte aus dem Süden geschickt hat. Das Papier ist rau und nimmt die Tinte fast gierig auf."),
                    p("Lesen Sie mit Geduld, schreiben Sie ohne Hast, und fürchten Sie nicht die leeren Tage zwischen den Kapiteln. Auch das Schweigen gehört zur Lektüre wie die Pause zur Musik."),
                )
            ),
        )

        return listOf(
            Book(
                id = "classic-zimmer",
                title = "Das Zimmer im dritten Stock",
                author = "Moritz Halden",
                year = "1918",
                language = "Deutsch",
                category = "Erzählung",
                description = "Eine ruhige mitteleuropäische Novelle über die Geometrie des Morgenlichts, alte Dielenböden und das langsame Abstreifen der Pflichten.",
                coverAsset = "covers/cover_verwandlung_1796242411084.jpg",
                format = BookFormat.KLASSIKER,
                chapters = book1Chapters,
                totalWords = book1Chapters.sumOf { it.wordCount },
                scrollProgress = 28,
                addedAt = now - 1000L * 60 * 60 * 48,
                lastReadAt = now - 1000L * 60 * 35,
                isPreloaded = true,
            ),
            Book(
                id = "classic-deich",
                title = "Chronik vom grauen Deich",
                author = "Henrik Claussen",
                year = "1884",
                language = "Deutsch",
                category = "Küstenchronik",
                description = "Zwischen Watt, Sturmflut und Deichkrone: die Aufzeichnungen eines jungen Deichvogts an der nordfriesischen Küste.",
                coverAsset = "covers/cover_schimmelreiter_1796242411385.jpg",
                format = BookFormat.KLASSIKER,
                chapters = book2Chapters,
                totalWords = book2Chapters.sumOf { it.wordCount },
                scrollProgress = 0,
                addedAt = now - 1000L * 60 * 60 * 72,
                isPreloaded = true,
            ),
            Book(
                id = "classic-fluss",
                title = "Vom Lauschen am Fluss",
                author = "Lukas Bergmann",
                year = "1926",
                language = "Deutsch",
                category = "Betrachtungen",
                description = "Drei morgendliche Meditationen über Strömung, Geduld und die stille Weisheit der Wiederkehr.",
                coverAsset = "covers/cover_siddhartha_1796242412148.jpg",
                format = BookFormat.KLASSIKER,
                chapters = book3Chapters,
                totalWords = book3Chapters.sumOf { it.wordCount },
                scrollProgress = 0,
                addedAt = now - 1000L * 60 * 60 * 96,
                isPreloaded = true,
            ),
            Book(
                id = "classic-briefe",
                title = "Zwölf Briefe über das Lesen",
                author = "Clara von Hohenstein",
                year = "1912",
                language = "Deutsch",
                category = "Briefsammlung",
                description = "Eine feinsinnige Korrespondenz über Langsamkeit, Bleistiftnotizen am Buchrand und die Kunst des ungestörten Verweilens.",
                coverAsset = "covers/cover_briefe_1796242411709.jpg",
                format = BookFormat.KLASSIKER,
                chapters = book4Chapters,
                totalWords = book4Chapters.sumOf { it.wordCount },
                scrollProgress = 64,
                addedAt = now - 1000L * 60 * 60 * 120,
                lastReadAt = now - 1000L * 60 * 60 * 6,
                isPreloaded = true,
            ),
        )
    }
}
