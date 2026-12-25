import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

/// Configures deterministic offline font loading for widget tests and preloads
/// bundled Cairo Arabic font variants so async `FontLoader.load()` does not emit
/// late `fontsChange` notifications during widget tree teardown.
Future<void> configureWidgetTestFonts() async {
  TestWidgetsFlutterBinding.ensureInitialized();
  GoogleFonts.config.allowRuntimeFetching = false;

  // Preload only bundled assets (`assets/fonts/Cairo-Regular.ttf` & `Cairo-Bold.ttf`)
  // while no widget tree is mounted so FontLoader.load() and its `fontsChange`
  // platform notification finish before any test runs.
  GoogleFonts.cairo(fontWeight: FontWeight.w400);
  GoogleFonts.cairo(fontWeight: FontWeight.w700);

  try {
    await GoogleFonts.pendingFonts();
  } catch (_) {
    // Ignore missing non-bundled font variants cleanly when offline.
  }
  await Future<void>.delayed(Duration.zero);
}
