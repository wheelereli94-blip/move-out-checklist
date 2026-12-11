// Built-in baseline checklist data. Pure data, no browser APIs.
// Each item: id (stable, used for saved checkmarks), text, minutes (rough
// time for one person), deposit (true = landlords often check this before
// returning a deposit).

export const HOME_TYPES = [
  { id: 'studio', label: 'Studio' },
  { id: 'apartment', label: 'Apartment' },
  { id: 'townhouse', label: 'Condo or townhouse' },
  { id: 'house', label: 'House' },
];

// max = how many of this room someone can pick (1 = on/off).
export const ROOM_TYPES = [
  { id: 'kitchen', label: 'Kitchen', max: 2 },
  { id: 'appliances', label: 'Appliances', max: 1 },
  { id: 'bathroom', label: 'Bathroom', max: 6 },
  { id: 'bedroom', label: 'Bedroom', max: 6 },
  { id: 'living', label: 'Living room', max: 2 },
  { id: 'dining', label: 'Dining area', max: 1 },
  { id: 'laundry', label: 'Laundry', max: 1 },
  { id: 'entry', label: 'Entry and halls', max: 1 },
  { id: 'garage', label: 'Garage', max: 1 },
  { id: 'outdoor', label: 'Outdoor or patio', max: 1 },
];

export const DEFAULT_ROOMS = {
  studio: { kitchen: 1, appliances: 1, bathroom: 1, living: 1, entry: 1 },
  apartment: { kitchen: 1, appliances: 1, bathroom: 1, bedroom: 1, living: 1, entry: 1 },
  townhouse: { kitchen: 1, appliances: 1, bathroom: 2, bedroom: 2, living: 1, dining: 1, laundry: 1, entry: 1, outdoor: 1 },
  house: { kitchen: 1, appliances: 1, bathroom: 2, bedroom: 3, living: 1, dining: 1, laundry: 1, entry: 1, garage: 1, outdoor: 1 },
};

// Items shared by most "living space" rooms.
const WALLS_AND_FIXTURES = [
  { id: 'walls', text: 'Wipe scuffs and marks off walls (test a hidden spot first)', minutes: 15, deposit: true },
  { id: 'nail-holes', text: 'Fill small nail holes if your lease allows, or ask the landlord', minutes: 10, deposit: true },
  { id: 'switches', text: 'Wipe light switches, outlets and switch plates', minutes: 3, deposit: false },
  { id: 'doors', text: 'Wipe doors, door frames and handles', minutes: 5, deposit: false },
  { id: 'baseboards', text: 'Dust and wipe baseboards', minutes: 10, deposit: true },
  { id: 'windows', text: 'Clean inside of windows and window sills', minutes: 10, deposit: true },
  { id: 'tracks', text: 'Vacuum and wipe window tracks and sliding door tracks', minutes: 8, deposit: true },
  { id: 'blinds', text: 'Dust or wipe blinds; check for bent or broken slats', minutes: 10, deposit: true },
  { id: 'lights', text: 'Dust light fixtures and ceiling fan blades; replace dead bulbs', minutes: 8, deposit: true },
  { id: 'vents', text: 'Dust air vents and return grilles', minutes: 4, deposit: false },
  { id: 'cobwebs', text: 'Remove cobwebs from ceiling corners', minutes: 3, deposit: false },
];

const FLOORS = [
  { id: 'floor-edges', text: 'Vacuum edges and corners of the floor', minutes: 5, deposit: false },
  { id: 'floors', text: 'Vacuum carpet or sweep and mop hard floors', minutes: 15, deposit: true },
  { id: 'carpet-spots', text: 'Spot-treat carpet stains (check lease for professional carpet cleaning)', minutes: 15, deposit: true },
];

function withPrefix(list) {
  return list.map((item) => ({ ...item }));
}

export const BASELINE = {
  kitchen: [
    { id: 'empty', text: 'Empty every cabinet, drawer and the pantry', minutes: 15, deposit: true },
    { id: 'cabinets-in', text: 'Wipe inside cabinets and drawers; remove shelf liner you added', minutes: 25, deposit: true },
    { id: 'cabinets-out', text: 'Wipe cabinet doors, fronts and handles (grease builds up near the stove)', minutes: 15, deposit: true },
    { id: 'counters', text: 'Clean and degrease countertops and backsplash', minutes: 10, deposit: true },
    { id: 'sink', text: 'Scrub sink, faucet and drain; remove water spots', minutes: 8, deposit: true },
    { id: 'disposal', text: 'Run and freshen the garbage disposal; clear the drain stopper', minutes: 3, deposit: false },
    { id: 'under-sink', text: 'Clean under the sink; check for leaks', minutes: 5, deposit: false },
    { id: 'top-cabinets', text: 'Wipe tops of cabinets and the fridge (dust and grease)', minutes: 8, deposit: false },
    ...withPrefix(WALLS_AND_FIXTURES.filter((i) => !['nail-holes', 'blinds'].includes(i.id))),
    { id: 'floor-kitchen', text: 'Sweep and mop floor, including under the edge of cabinets', minutes: 15, deposit: true },
    { id: 'trash-can', text: 'Empty and wash the trash and recycling bins', minutes: 5, deposit: false },
  ],
  appliances: [
    { id: 'oven-inside', text: 'Clean inside the oven: racks, walls, floor and door glass', minutes: 45, deposit: true },
    { id: 'stovetop', text: 'Clean stovetop, burners, drip pans and knobs', minutes: 20, deposit: true },
    { id: 'hood', text: 'Degrease range hood and soak or wash the hood filter', minutes: 15, deposit: true },
    { id: 'fridge-inside', text: 'Empty and clean inside the fridge and freezer: shelves, drawers, door seals', minutes: 30, deposit: true },
    { id: 'fridge-outside', text: 'Wipe fridge outside, handles and top', minutes: 5, deposit: false },
    { id: 'under-appliances', text: 'If movable, pull out stove and fridge and clean under and behind them', minutes: 20, deposit: true },
    { id: 'microwave', text: 'Clean inside the microwave, turntable and door', minutes: 8, deposit: true },
    { id: 'dishwasher', text: 'Clean dishwasher filter, door edges and seals; run an empty cycle', minutes: 15, deposit: true },
    { id: 'small-appliances', text: 'Wipe any landlord-owned small appliances you used', minutes: 5, deposit: false },
    { id: 'manuals', text: 'Leave appliance manuals and parts where you found them', minutes: 2, deposit: false },
  ],
  bathroom: [
    { id: 'empty', text: 'Empty medicine cabinet, vanity drawers and under-sink cabinet', minutes: 8, deposit: true },
    { id: 'cabinets', text: 'Wipe inside and outside of vanity and medicine cabinet', minutes: 10, deposit: true },
    { id: 'toilet', text: 'Scrub toilet bowl, seat, hinges and tank lid', minutes: 10, deposit: true },
    { id: 'toilet-base', text: 'Clean around the toilet base and behind it', minutes: 5, deposit: true },
    { id: 'tub', text: 'Scrub tub or shower floor and remove soap scum', minutes: 15, deposit: true },
    { id: 'shower-glass', text: 'Clean shower glass or doors; remove hard water spots; wash or replace liner', minutes: 10, deposit: true },
    { id: 'grout', text: 'Scrub tile grout and caulk; treat mildew', minutes: 20, deposit: true },
    { id: 'fixtures', text: 'Polish faucets, shower head and drain covers', minutes: 5, deposit: false },
    { id: 'sink', text: 'Clean sink and counter', minutes: 5, deposit: true },
    { id: 'mirror', text: 'Clean mirror streak-free', minutes: 3, deposit: false },
    { id: 'fan', text: 'Dust the exhaust fan cover', minutes: 5, deposit: true },
    { id: 'drains', text: 'Clear hair from drains; make sure they flow', minutes: 5, deposit: false },
    ...withPrefix(WALLS_AND_FIXTURES.filter((i) => ['walls', 'switches', 'doors', 'baseboards', 'lights'].includes(i.id))),
    { id: 'floor-bath', text: 'Mop floor, including corners and behind the door', minutes: 8, deposit: true },
    { id: 'trash-can', text: 'Empty and wipe the trash can', minutes: 2, deposit: false },
  ],
  bedroom: [
    { id: 'closet', text: 'Empty closet; wipe shelves, rod and closet floor', minutes: 10, deposit: true },
    { id: 'closet-doors', text: 'Check closet doors slide and sit on their tracks', minutes: 3, deposit: false },
    ...withPrefix(WALLS_AND_FIXTURES),
    ...withPrefix(FLOORS),
    { id: 'furniture-marks', text: 'Check for dents or marks where furniture stood', minutes: 3, deposit: true },
  ],
  living: [
    ...withPrefix(WALLS_AND_FIXTURES),
    { id: 'mounts', text: 'Remove TV mounts, hooks and adhesive strips you added (check lease)', minutes: 10, deposit: true },
    { id: 'fireplace', text: 'If there is a fireplace, clean out ash and wipe the screen', minutes: 15, deposit: false },
    ...withPrefix(FLOORS),
  ],
  dining: [
    ...withPrefix(WALLS_AND_FIXTURES.filter((i) => i.id !== 'blinds')),
    { id: 'chandelier', text: 'Dust the light over the table', minutes: 5, deposit: false },
    ...withPrefix(FLOORS.filter((i) => i.id !== 'carpet-spots')),
  ],
  laundry: [
    { id: 'washer', text: 'Clean washer drum, door seal (front-loader) and detergent drawer', minutes: 15, deposit: true },
    { id: 'dryer-lint', text: 'Clean dryer lint trap and wipe the drum', minutes: 5, deposit: true },
    { id: 'behind-machines', text: 'If movable, clean behind and under washer and dryer', minutes: 15, deposit: true },
    { id: 'shelves', text: 'Empty and wipe laundry shelves and cabinets', minutes: 5, deposit: false },
    { id: 'utility-sink', text: 'Scrub the utility sink if there is one', minutes: 5, deposit: false },
    ...withPrefix(WALLS_AND_FIXTURES.filter((i) => ['walls', 'switches', 'baseboards', 'vents'].includes(i.id))),
    { id: 'floor-laundry', text: 'Sweep and mop the floor', minutes: 5, deposit: true },
  ],
  entry: [
    { id: 'front-door', text: 'Wipe front door inside and out, handle and peephole', minutes: 5, deposit: false },
    { id: 'coat-closet', text: 'Empty coat closet; wipe shelves and floor', minutes: 5, deposit: true },
    { id: 'stairs', text: 'Vacuum stairs and wipe railings', minutes: 15, deposit: true },
    { id: 'smoke-detectors', text: 'Make sure smoke and CO detectors are in place and working', minutes: 5, deposit: true },
    { id: 'thermostat', text: 'Wipe thermostat; set it as the landlord asked', minutes: 2, deposit: false },
    ...withPrefix(WALLS_AND_FIXTURES.filter((i) => ['walls', 'nail-holes', 'switches', 'doors', 'baseboards', 'lights', 'cobwebs'].includes(i.id))),
    ...withPrefix(FLOORS.filter((i) => i.id !== 'carpet-spots')),
    { id: 'doormat', text: 'Shake out or remove your doormat', minutes: 2, deposit: false },
  ],
  garage: [
    { id: 'empty', text: 'Remove all your items, boxes and chemicals', minutes: 30, deposit: true },
    { id: 'sweep', text: 'Sweep the garage floor', minutes: 15, deposit: true },
    { id: 'oil', text: 'Treat oil stains on the floor', minutes: 15, deposit: true },
    { id: 'shelves', text: 'Wipe shelves and workbench', minutes: 10, deposit: false },
    { id: 'cobwebs-garage', text: 'Knock down cobwebs and dust the door opener', minutes: 5, deposit: false },
    { id: 'remotes', text: 'Gather garage door remotes to hand back', minutes: 2, deposit: true },
  ],
  outdoor: [
    { id: 'sweep', text: 'Sweep patio, deck or balcony', minutes: 10, deposit: true },
    { id: 'railings', text: 'Wipe railings and outdoor light covers', minutes: 10, deposit: false },
    { id: 'remove', text: 'Remove plants, pots, grills and furniture you brought', minutes: 15, deposit: true },
    { id: 'yard', text: 'Pick up yard debris and pet waste; mow if your lease requires it', minutes: 30, deposit: true },
    { id: 'sliding-screen', text: 'Clean sliding door screen and track', minutes: 5, deposit: true },
    { id: 'trash-bins', text: 'Empty and rinse outdoor trash bins; put them back', minutes: 10, deposit: false },
  ],
};

// Always included at the end of every checklist.
export const WHOLE_HOME = {
  id: 'whole-home',
  label: 'Whole home and handover',
  items: [
    { id: 'trash', text: 'Take out all trash; leave nothing in bins (check bulk pickup rules)', minutes: 20, deposit: true },
    { id: 'belongings', text: 'Walk through every room, closet and cabinet for things left behind', minutes: 10, deposit: true },
    { id: 'damage', text: 'Note any damage and tell the landlord in writing', minutes: 10, deposit: true },
    { id: 'bulbs', text: 'Check every light works; replace dead bulbs', minutes: 10, deposit: true },
    { id: 'odors', text: 'Air out the home; deal with smoke or pet odors', minutes: 10, deposit: true },
    { id: 'photos', text: 'Take dated final walkthrough photos and a video of every room', minutes: 15, deposit: true },
    { id: 'meters', text: 'Photo the utility meters; set up final readings or transfers', minutes: 10, deposit: false },
    { id: 'keys', text: 'Return all keys, fobs, mailbox keys, parking passes and garage remotes', minutes: 5, deposit: true },
    { id: 'address', text: 'Give the landlord your forwarding address in writing for the deposit', minutes: 5, deposit: true },
    { id: 'lock-up', text: 'Close and lock all windows and doors on the way out', minutes: 5, deposit: false },
  ],
};
