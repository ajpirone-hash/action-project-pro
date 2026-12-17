/* Action Project PRO: the standard site walkthrough checklist (v0.80).
   Used by the job's "Site walkthrough" card (index.html) and the crew page (walk.html).
   Each item: id (never reuse an id: answers are saved under it), q (the question), o (quick-pick answers, optional),
   h (a short hint shown under the question, optional). Items without o take a typed answer.
   Built from Action's own field checks (L-10: wall type at drops, existing pipe material, riser / drop lengths, pipe on wall)
   plus common plumbing / mechanical pre-construction walk items: access and staging, existing conditions and tie-ins,
   structure to hang from, shutdowns, hot work / confined space / locates, conflicts with other trades, testing water and drains. */
window.WALK_CHECKLIST = [
  {id:'site', t:'Site & access', items:[
    {id:'s1', q:'Site contact on the day (name and phone)', h:'GC super, facility contact or owner rep'},
    {id:'s2', q:'Work hours, and when noisy or shutdown work is allowed'},
    {id:'s3', q:'Badging, escort or safety orientation needed?', o:['Yes','No']},
    {id:'s4', q:'Parking and truck access for deliveries'},
    {id:'s5', q:'Laydown / staging area and gang box spot'},
    {id:'s6', q:'Route in for material (doors, hallways, freight elevator size)'},
    {id:'s7', q:'Lift or ladder needed to reach the work?', o:['Ladder','Scissor lift','Boom lift','Scaffold','None']},
    {id:'s8', q:'Occupied space: floor protection, dust control or ICRA needed?', o:['Yes','No']},
  ]},
  {id:'exist', t:'Existing conditions & tie-ins', items:[
    {id:'e1', q:'Existing pipe material at the tie-ins', o:['Copper','Black steel','Galvanized','Stainless','CPVC','PVC','Cast iron','PEX']},
    {id:'e2', q:'Existing pipe sizes at the tie-ins'},
    {id:'e3', q:'Condition of existing pipe and valves', o:['Good','Fair','Poor'], h:'Corrosion, leaks, old repairs'},
    {id:'e4', q:'Do the existing isolation valves hold, or is a drain-down needed?', o:['Valves hold','Drain-down','Not tested']},
    {id:'e5', q:'Insulation on existing pipe', o:['None','Fiberglass','Foam','Suspect asbestos']},
    {id:'e6', q:'Anything to demo or abandon, and is it still live?'},
    {id:'e7', q:'Do field conditions match the drawings?', o:['Yes','No'], h:'If not, note what is different for an RFI'},
  ]},
  {id:'build', t:'Walls, floors & ceilings', items:[
    {id:'w1', q:'Wall type at the drops and penetrations', o:['Drywall','CMU','Concrete','Metal panel','Tile','Brick']},
    {id:'w2', q:'Floor type and slab thickness (anything to core or saw cut)'},
    {id:'w3', q:'Ceiling type', o:['Open to structure','Lay-in grid','Hard lid','None']},
    {id:'w4', q:'Ceiling height and height to structure / deck'},
    {id:'w5', q:'Room above the ceiling for the pipe and its slope', o:['Open','Tight','Very tight']},
    {id:'w6', q:'What can we hang from?', o:['Bar joist','Steel beam','Metal deck','Concrete','Strut / trapeze']},
    {id:'w7', q:'Fire-rated walls or floors that need firestopping?', o:['Yes','No']},
    {id:'w8', q:'X-ray or GPR scan needed before coring?', o:['Yes','No']},
  ]},
  {id:'util', t:'Utilities & shutoffs', items:[
    {id:'u1', q:'Domestic water main shutoff location'},
    {id:'u2', q:'Water or gas shutdown needed? Notice and who approves it', o:['Yes','No']},
    {id:'u3', q:'Gas shutoff and meter location'},
    {id:'u4', q:'Water heater / boiler location, type and size'},
    {id:'u5', q:'Sanitary / storm: where the mains run, inverts, cleanouts'},
    {id:'u6', q:'Hydronic or process systems: drain-down and refill plan'},
    {id:'u7', q:'Power for tools close by (outlets, panel)?', o:['Yes','No']},
    {id:'u8', q:'Water for testing / flushing and a drain to dump to?', o:['Yes','No']},
  ]},
  {id:'runs', t:'Runs & measurements', items:[
    {id:'r1', q:'Riser and drop lengths measured'},
    {id:'r2', q:'Do run lengths match the drawings?', o:['Yes','No']},
    {id:'r3', q:'Where does the pipe run?', o:['On the wall','Overhead','At the floor','In a trench']},
    {id:'r4', q:'Conflicts with duct, conduit, sprinkler or structure'},
    {id:'r5', q:'Equipment connection sizes and locations verified', h:'Model / tag numbers, connection size and type'},
    {id:'r6', q:'Enough slope for drains and condensate?', o:['Yes','No']},
  ]},
  {id:'safe', t:'Coordination & safety', items:[
    {id:'c1', q:'Other trades working in the area'},
    {id:'c2', q:'Hot work permit needed (brazing, welding)?', o:['Yes','No']},
    {id:'c3', q:'Confined space, excavation or trenching?', o:['Yes','No']},
    {id:'c4', q:'Underground locate (811) needed before digging?', o:['Yes','No']},
    {id:'c5', q:'Lockout / tagout needed on equipment?', o:['Yes','No']},
    {id:'c6', q:'Owner equipment or finishes to protect or move'},
  ]},
  {id:'wrap', t:'Wrap up', items:[
    {id:'x1', q:'Photos taken and put in the photo folder?', o:['Yes','No']},
    {id:'x2', q:'Questions that need an RFI'},
    {id:'x3', q:'Anything that changes the price or the schedule'},
  ]},
];
