import 'package:flutter_test/flutter_test.dart';

import '../helpers/widget_test_fonts.dart';
import 'e2e_harness.dart';

void main() {
  setUpAll(() async {
    await configureWidgetTestFonts();
  });

  testWidgets(
    'Phase 7 Full E2E Journeys: Splash -> Login -> 2FA -> Dashboard -> Tabs -> 404 -> Maintenance -> Session Expiry',
    (tester) async {
      await runAllAfabE2eJourneys(tester);
    },
  );
}
