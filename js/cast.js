/* Who can sit down at the table. `file` is the model in assets/people, `sex` picks the matching
   motion-capture set, `gesture` is the habit they fall back on while they think. */
export const CAST = {
  Ashworth: {file: 'Male_Adult_03',      sex: 'm', gesture: 'think'},
  Odette:   {file: 'Female_Party_02',    sex: 'f', gesture: 'look'},
  Kessler:  {file: 'Business_Male_04',   sex: 'm', gesture: 'face'},
  Marlowe:  {file: 'Business_Female_02', sex: 'f', gesture: 'think'},
  Dante:    {file: 'Business_Male_05',   sex: 'm', gesture: 'think'},
  Ines:     {file: 'Female_Adult_11',    sex: 'f', gesture: 'face'},
  Linden:   {file: 'Business_Male_02',   sex: 'm', gesture: 'scratch'},
  Vivian:   {file: 'Business_Female_01', sex: 'f', gesture: 'think'},
  Sloane:   {file: 'Business_Female_04', sex: 'f', gesture: 'scratch'},
  Conductor:{file: 'Pilot_Male_01',      sex: 'm', gesture: 'look'},
};
