import XCTest

/// Runs the real iPhone app in the simulator and checks that the library sections load their
/// bundled data inside WKWebView, and that the error-report form opens.
final class ZAADUITests: XCTestCase {
    func testSectionsLoadInsideTheApp() throws {
        let app = XCUIApplication()
        app.launch()
        let web = app.webViews.firstMatch
        XCTAssertTrue(web.waitForExistence(timeout: 30))

        func open(_ tile: String) {
            let link = web.links[tile].firstMatch
            XCTAssertTrue(link.waitForExistence(timeout: 20), tile)
            link.tap()
        }
        func expect(_ text: String, _ section: String) {
            let found = web.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", text)).firstMatch
            if !found.waitForExistence(timeout: 30) {
                let page = web.staticTexts.allElementsBoundByIndex.prefix(40).map { $0.label }.joined(separator: " | ")
                XCTFail(section + ": " + text + " — page shows: " + page)
            }
            XCTAssertFalse(web.staticTexts["تعذّر فتح البيانات. أعد المحاولة."].exists, section)
        }
        func home() { web.links["الرئيسية"].firstMatch.tap() }

        open("المسابقات الدينية")
        XCTAssertTrue(web.buttons["ابدأ المسابقة"].waitForExistence(timeout: 30), "quiz")
        home()
        open("الأحاديث النبوية")
        expect("حديثًا في", "hadith")
        home()
        open("الأدعية والأذكار")
        expect("بابًا من حصن المسلم", "dhikr")
        home()
        open("قصص الأنبياء")
        expect("فصلًا", "prophets")
        home()
        open("الأسئلة والأجوبة")
        expect("سؤالًا وجوابًا", "qa")
        web.links["⚑ الإبلاغ عن خطأ"].firstMatch.tap()
        XCTAssertTrue(web.buttons["إرسال البلاغ"].waitForExistence(timeout: 20), "contact")
    }
}
