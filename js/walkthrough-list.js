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

/* v1.18 "Before we draw": the short list asked first, all taps. These are the site facts a drawing and a takeoff need
   before they start (water source, existing pipe and drain, what else is on the line, ceiling, framing).
   Each item: id (never reuse one), q, o (answers; the last is always "Don't know"), h (hint),
   m:1 = more than one answer can be picked (saved as "Copper, PEX"), x = an answer that clears the others,
   w:[other id, answer, answer...] = only asked when that other question has one of those answers. */
window.WALK_DK = "Don't know";
window.WALK_BEFORE = {id:'before', t:'Before we draw', items:[
  {id:'bd-src',  q:'Where does the water come from?', o:['City','Well']},
  {id:'bd-psw',  q:'Pressure switch setting', h:'On the label inside the switch cover', o:['30/50','40/60','Other'], w:['bd-src','Well']},
  {id:'bd-chk',  q:'Is there a check valve at the well tank?', o:['Yes','No'], w:['bd-src','Well']},
  {id:'bd-wmat', q:'Existing water pipe: what is it made of?', h:'Tap all that you see', m:1, o:['Copper','PEX','CPVC','Galvanized','Poly (HDPE)']},
  {id:'bd-wsz',  q:'Existing water pipe: what size?', o:['1/2"','3/4"','1"','1-1/4"','Bigger']},
  {id:'bd-wfit', q:'How is the existing water pipe joined?', h:'Tap all that you see', m:1, o:['Soldered','Crimp ring','Push-fit (SharkBite)','Glued','Threaded']},
  {id:'bd-dmat', q:'Existing drain where we tie in: what is it made of?', m:1, o:['PVC','Cast iron','ABS','Copper']},
  {id:'bd-dsz',  q:'Existing drain where we tie in: what size?', o:['1-1/2"','2"','3"','4"']},
  {id:'bd-main', q:'Size of the main drain', o:['3"','4"','6"']},
  {id:'bd-other',q:'What else drains into that line?', h:'Tap all that you see', m:1, x:'Nothing else', o:['Toilet','Sink','Floor drain','Hub drain','Washer','Nothing else']},
  {id:'bd-ceil', q:'Ceiling where the pipe runs', o:['Open','Drop tile','Drywall']},
  {id:'bd-fr',   q:'Wall framing', o:['Wood stud','Metal stud','Block or concrete']},
  {id:'bd-frd',  q:'How deep is the framing?', o:['2x4 (3-1/2")','2x6 (5-1/2")','Other'], w:['bd-fr','Wood stud','Metal stud']},
].map(function(it){ it.o = it.o.concat(window.WALK_DK); it.b = 1; return it; })};
/* Shared by the app and the crew page: the answers picked on an item ("Copper, PEX" -> ['Copper','PEX']), toggling one, and whether an item is asked. */
window.WalkQ = {
  picked: function(it, a){ a = String(a||''); if(!a) return []; return it.m ? a.split(', ').filter(function(x){ return it.o.indexOf(x)>=0; }) : [a]; },
  toggle: function(it, a, o){
    var cur = this.picked(it, a), was = cur.indexOf(o)>=0;
    if(!it.m) return was ? '' : o;
    if(o===window.WALK_DK || o===it.x) return was ? '' : o;
    var keep = cur.filter(function(x){ return x!==window.WALK_DK && x!==it.x && x!==o; }); if(!was) keep.push(o);
    return it.o.filter(function(x){ return keep.indexOf(x)>=0; }).join(', ');
  },
  asked: function(it, answerOf){ if(!it.w) return true; var got = String(answerOf(it.w[0])||'').split(', '); return it.w.slice(1).some(function(v){ return got.indexOf(v)>=0; }); },
  dk: function(a){ return String(a||'')===window.WALK_DK; }
};
