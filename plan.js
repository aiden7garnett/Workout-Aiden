// Your training plan. Edit this file to change exercises; logs are kept by exercise name + session.
// Item format: [label, name, sets, reps, kind, detail, note]
//   kind: 'l' = lift (weight + reps), 'c' = check off only
window.PLAN = [
  {id: 's1', name: 'Session 1', focus: 'Jumps, front squats, upper pull', blocks: [
    ['A', [
      ['1a', 'Trap Bar Jumps', 4, '4', 'l'],
      ['2a', 'Low Drop Jumps', 3, '4', 'l', '', 'Replace with drop landings for knees if needed'],
      ['3a', 'MB Rot. Throws', 3, '4e', 'l']]],
    ['B', [
      ['1b', 'Front Squats', 4, '4', 'l'],
      ['2b', 'SL BB RDL', 4, '4e', 'l']]],
    ['C', [
      ['1c', 'Pull-ups', 3, '12', 'l'],
      ['2c', 'HK SA Press', 3, '12', 'l'],
      ['3c', 'Loaded Calf Raises', 3, '12', 'l']]]]},
  {id: 's2', name: 'Session 2', focus: 'Power clean, lunges, bench, rows', blocks: [
    ['A', [
      ['1a', 'Power Clean', 3, '5', 'l'],
      ['2a', 'Repeated Broad Jumps', 3, '3', 'l']]],
    ['B', [
      ['1b', 'Split Squat Jump', 3, '4e', 'l', '', 'Weighted'],
      ['2b', 'Rev Lunges', 4, '4', 'l', '', 'Front loaded'],
      ['2c', 'Incline Bench', 4, '4', 'l']]],
    ['C', [
      ['3a', 'MB Throws', 3, '10', 'l'],
      ['3b', 'BB Bent over Rows', 3, '10', 'l'],
      ['3c', 'Elevated Bridges', 3, '8e', 'l', '', 'With 5 second hold at top']]]]},
  {id: 's3', name: 'Session 3', focus: 'Single-leg strength and knees', blocks: [
    ['A', [
      ['1', 'SE ATG Front Squat', 3, '3', 'l', '', 'Slow eccentric'],
      ['2', 'SL Hip Thrust ISO', 3, '12 sec', 'l'],
      ['3', 'SE SL Box Squat', 3, '4', 'l', '', 'Goblet'],
      ['4', 'SL Knee Extension (machine)', 3, '30 sec', 'l']]],
    ['Finisher', [
      ['5', 'Uphill Backwards Walking', 1, 'Lots', 'c', 'As long as you want']]]]},
  {id: 'runs', name: 'Runs', focus: 'Hill sprints and grass work', blocks: [
    ['Hill sprints', [
      ['1', 'Acceleration', 1, '10 × 30m', 'c', 'Walk back'],
      ['2', 'Conditioning', 1, '6 × stop sign to top of Nevis', 'c', 'Walk back'],
      ['3', 'Acceleration bounds', 3, '3 × 20m bounds', 'c', 'Walk back between reps, 5 min between sets']]],
    ['On grass', [
      ['4', 'Run the length, jog the width', 1, '4 laps', 'c', '1 lap each rep'],
      ['5', 'Skip the length', 4, '1', 'c', 'Alternate forward and backward, then 25 push-ups + 25 prison squats']]]]}
];

// Every Single Day: [name, video link, instructions, hold timer seconds (optional)]
window.DAILY = [
  ['Stairwalks', '', ['Walk DOWN the stairs as slowly as possible. Pause a few extra seconds at the points that hurt.', 'Then walk UP the stairs BACKWARDS as slowly as possible.']],
  ['Knee Extension ISO', 'https://youtube.com/shorts/o_YCb9T_BTg?si=PMX_gE2Bpo7PkTS4', ['3x/day, every 4–6 hours. Hold 30–45 seconds each leg.', 'ISO wall sit', 'Front heel elevated split squat', 'Knee extension machine ISOs', 'Sit down and press a yoga ball against the wall'], 30],
  ['Airplane / Hip Shifts', 'https://youtube.com/shorts/rpV6Dhm8qqU?si=L_Ny3ODd5D4k65bm', ['Wall-supported airplanes', 'Foam roller on wall (ab & ad)', 'Quadruped hip shifts', 'Standing hip shifts']],
  ['Foot / Ankle Mobility', 'https://youtube.com/shorts/u1ODKbB095g?si=wvcYxVCA0otiq0dP', ['Toe extension: toe sits, alternating toe control', 'Ankle rockers: heel on ground, weighted', 'Plantar flexion: seated anterior tib stretch']],
  ['Hamstring ISO', '', ['Soleus holds (toes on wall)', 'Heel on elevated surface with long lever'], 30],
  ['Thoracic Mobility', 'https://youtube.com/shorts/0kufxXDBXw8?si=paSrQdEzvu0WxmAG', ['Quadruped thoracic rotations with foam roller', 'Half-kneeling against the wall']]
];
