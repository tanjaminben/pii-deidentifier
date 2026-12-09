// Sample files for "Try a sample" (Ben, 2026-12-08: one sample did not show what the tool does
// for each kind of user). People are historical figures. Every contact value is reserved for
// documentation or testing: example domains, 555-01xx numbers, documentation IP ranges, card
// test numbers, NHS 999 test numbers, the RFC 7042 documentation MAC block. The SSNs are two
// famous published examples (078-05-1120, printed on a 1938 wallet insert, and 219-09-9999, from
// an SSA advertisement). The UK postcodes belong to a museum, a gallery and two parliaments,
// buildings where nobody lives (review, 2026-12-08: Buckingham Palace and Downing Street are homes). tests/samples.test.mjs checks each file
// still finds what its label promises.

const CONTACTS = `full_name,email,phone,dob,ssn,card_number,street_address,zip,ip,company,job_title
Ada Lovelace,ada.lovelace@analyticalengine.example,+1 415 555 0134,1985-12-10,078-05-1120,4111111111111111,12 Example Street,94107,192.0.2.10,Analytical Engine Inc,Chief Mathematician
Grace Hopper,grace.hopper@fleetworks.example,(202) 555-0119,1980-01-15,219-09-9999,5555555555554444,48 Sample Avenue,20500,198.51.100.4,Fleetworks Ltd,Rear Admiral
Alan Turing,alan.t@bletchley.example,+44 7700 900123,1978-06-23,219-09-9999,378282246310005,7 Fixture Lane,02139,203.0.113.7,Bletchley Park Co.,Cryptographer
Marie Curie,curie@radium.example,+1 617 555 0182,1990-11-07,078-05-1120,6011111111111117,90 Placeholder Road,75005,198.51.100.42,Radium GmbH,Physicist
Katherine Johnson,katherine.j@orbital.example,+1 212 555 0100,1975-08-26,219-09-9999,4242424242424242,300 Notreal Drive,20024,192.0.2.5,Orbital LLC,Aerospace Engineer`;

const EMPLOYEES = `employee_name,work_email,mobile,date_of_birth,ssn,home_address,city,salary,manager_notes
Florence Nightingale,f.nightingale@wardrounds.example,(312) 555-0177,1982-05-12,078-05-1120,14 Sample Street,"Chicago, IL",88000,Asked to be called on (312) 555-0177 after 6pm. Covers for Mary Seacole in March.
Mary Seacole,m.seacole@wardrounds.example,(718) 555-0143,1979-11-23,219-09-9999,22 Fixture Road,"Brooklyn, NY",91500,Returning from leave. Personal email mary.s@example.org on file.
Benjamin Banneker,b.banneker@almanac.example,(410) 555-0158,1988-11-09,078-05-1120,5 Placeholder Lane,"Baltimore, MD",76250,Relocating; forward post to 9 Example Way.
Rosalind Franklin,r.franklin@helix.example,(617) 555-0121,1991-07-25,219-09-9999,31 Notreal Avenue,"Cambridge, MA",102000,Badge reissued after loss. IP 198.51.100.23 flagged on the VPN log.`;

const SUPPORT_LOG = `2026-11-02T09:14:07Z INFO ticket=48211 from=grace.hopper@fleetworks.example ip=198.51.100.4 msg="Can't sign in. Call me on (202) 555-0119."
2026-11-02T09:31:52Z WARN ticket=48212 from=alan.t@bletchley.example ip=203.0.113.7 msg="Charged twice on card 4242 4242 4242 4242, please refund."
2026-11-02T10:02:18Z INFO ticket=48213 from=curie@radium.example ip=2001:db8::17 msg="Reset link https://portal.example.com/reset?u=curie expired."
2026-11-02T10:45:33Z INFO ticket=48214 from=katherine.j@orbital.example ip=192.0.2.5 msg="New laptop, MAC 00:00:5e:00:53:2c, needs whitelisting."
2026-11-02T11:20:41Z ERROR ticket=48215 from=ada.lovelace@analyticalengine.example ip=192.0.2.10 msg="Account shows SSN 078-05-1120, which is not mine."`;

const NHS_PATIENTS = `nhs_number,patient_name,postcode,date_of_birth,email,clinic_notes
999 123 5671,Edward Jenner,WC1B 3DG,1949-05-17,e.jenner@vaccine.example,Follow-up booked. Lives near WC1B 3DG.
999 123 6783,Elizabeth Garrett Anderson,SE1 9TG,1936-06-09,e.anderson@surgery.example,Prefers letters to email.
999 123 7895,John Snow,EH99 1SP,1953-03-15,j.snow@broadstreet.example,Referred by Dr Jenner. NHS 999 123 5671 is a relative.
999 123 9006,Mary Somerville,CF99 1SN,1980-12-26,m.somerville@orbits.example,Asked for results by phone.`;

export const SAMPLES = [
  { id: "contacts", label: "Customer contacts", file: "sample-contacts.csv", type: "text/csv", text: CONTACTS },
  { id: "employees", label: "Employee records", file: "sample-employees.csv", type: "text/csv", text: EMPLOYEES },
  { id: "support-log", label: "Support log", file: "sample-support.log", type: "text/plain", text: SUPPORT_LOG },
  { id: "nhs-patients", label: "UK patients", file: "sample-patients.csv", type: "text/csv", text: NHS_PATIENTS },
];

export const sampleFile = (id) => {
  const s = SAMPLES.find((x) => x.id === id) || SAMPLES[0];
  return new File([s.text], s.file, { type: s.type });
};
