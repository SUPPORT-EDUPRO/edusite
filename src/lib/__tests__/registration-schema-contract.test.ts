import { readFileSync } from 'fs';
import { join } from 'path';

import { buildYoungEagles2027RegistrationRow } from '@/lib/persist-young-eagles-2027-registration';
import { initialYoungEagles2027RegistrationState } from '@/lib/young-eagles-2027-registration';
import { YOUNG_EAGLES_ORGANIZATION_ID } from '@/lib/young-eagles-registration';

/**
 * Schema-drift guard. The public form saves into EduDash-Pro (project lvvvjywrmpcqrpvuptdi),
 * not this repo's own Supabase project. A column name that is not in that table makes every
 * submission fail with an unknown-column error, and the parent only sees a generic message.
 *
 * The fixture is the live column list. When a migration changes `registration_requests`,
 * refresh it (command is in the fixture's `_comment`) and this test keeps the code honest.
 */
const live = JSON.parse(
  readFileSync(join(__dirname, 'fixtures/lvvv-registration-requests-columns.json'), 'utf8'),
) as { columns: string[] };

describe('registration insert matches the live registration_requests table', () => {
  it('only writes columns that exist in the live table', () => {
    const { row } = buildYoungEagles2027RegistrationRow({
      organizationId: YOUNG_EAGLES_ORGANIZATION_ID,
      values: { ...initialYoungEagles2027RegistrationState, childLegalName: 'Amahle Mokoena' },
      campaign: null,
    });
    const unknown = Object.keys(row).filter((column) => !live.columns.includes(column));
    expect(unknown).toEqual([]);
  });

  it('the fixture still looks like the real table', () => {
    expect(live.columns).toEqual(
      expect.arrayContaining(['organization_id', 'status', 'payment_reference', 'student_dob']),
    );
  });
});
