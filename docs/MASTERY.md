# Weapon mastery and charms

Numbers live in `src/data/mastery.ts` and `src/data/charms.ts`. Who owns what is worked out in `src/story/pockets.ts`, never stored twice.

## Lessons
A weapon teaches by being used its own way: one lesson from each creature, three from the big ones, none for mashing.

| Weapon | A lesson is |
|---|---|
| Sword | Parry somebody, and land the cut that follows |
| Claws | Land a cut in somebody's back |
| Hammer | Charge it, and land it on two at once, or after being hit |
| Staff | Fetch a spark back through somebody |

At 6 lessons the charged attack can be swapped for one of three. At 18, so can the weapon's own trick. Nothing is paid, and a mind can be changed whenever nobody is fighting.

## The choices
- **Out and Back**: The cut flies off the blade, goes through everybody, and comes back.
- **Straight Through**: You go with it. Through all of them and out the other side, untouched.
- **Round and Round**: Spin four times. You can walk while you do it.
- **Return to Sender**: The cut after a parry keeps going, as far as it can see.
- **And Another Thing**: One parry is good for three cuts, not one.
- **Sit Down**: The cut after a parry sits everybody near you down.
- **From Over There**: Leap nine metres onto somebody, claws first.
- **Up You Go**: Throws light ones in the air, where everything hurts more.
- **Hit and Run**: Five quick cuts, then you are somewhere else. Nothing can touch you on the way.
- **Next, Please**: Land behind one, press again, and you are behind another. Up to four.
- **Leave a Mark**: A cut in the back goes on hurting for five seconds.
- **Not There**: Roll past somebody, and a cat of dust stays where you were.
- **The Floor Goes Too**: Three blows in a line, each further off than the last.
- **Merry-Go-Round**: Round twice, dragging everybody in. Nothing stops it.
- **Loose Cobbles**: Breaks the ground for five seconds. Whoever walks on it trips.
- **Say That Again**: Put up with three hits, and the next charge takes no time at all.
- **Personal Space**: Each hit you put up with throws everybody back.
- **Feel Better Now**: Giving it back gives you 8 health for every hit you put up with.
- **Three at Once**: Three bolts, in a fan.
- **Wait There**: The bolt stops a little way off, and hums at everybody near it for three seconds.
- **Loud One**: Goes off on the first thing it meets, and takes the rest with it.
- **Mind the Step**: A spark on the ground goes off when somebody treads near it.
- **Round You Go**: Fetched sparks circle you for six seconds, and sting whoever comes close.
- **Fetch Them**: Fetched sparks go and find somebody, in place of coming back.

## Charms
Three at a time out of twenty-four. Each changes what is worth doing. None is a percentage.

- **A Wet Match**: Dodge at the last moment, and everybody near you catches fire. *Lying about in the meadow.*
- **A Long Straw**: While you are unhurt, every swing throws a cut of its own. *Lying about in the meadow.*
- **The Chipped Saucer**: A sharp parry freezes whoever swung. *A keepsake, from the meadow.*
- **Nib's Whistle**: A sharp parry makes Flicker ready at once. *A keepsake, from the meadow.*
- **A Thimble of Honey**: Critical hits give you 5 health. You stop healing by yourself. *A keepsake, from the meadow.*
- **Red Thread**: Beat somebody, and your next charge takes no time at all. *Lying about, one road on.*
- **A Pressed Nettle**: Hit you, and everybody near you is stung and thrown back. *Lying about, one road on.*
- **The Smallest Horseshoe**: Slams break shields and shatter ice. It takes you longer to get up. *A keepsake, one road on.*
- **A Loud Shell**: Every spell happens twice. You wait twice as long for the next. *Lying about, two roads on.*
- **A Hot Water Bottle**: While you purr, everybody near you nods off. *Lying about, two roads on.*
- **A Warm Marble**: Mana fills by itself in a fight. Hits no longer give you any. *A keepsake, two roads on.*
- **A Small Anchor**: Nothing knocks you off your feet. You only roll half as far. *Lying about, three roads on.*
- **The Tail of a Kite**: Roll through somebody, and they fall over. *Lying about, three roads on.*
- **A Candle End**: Out of mana? Spells cost 12 health instead. *A keepsake, three roads on.*
- **A Kite Bow**: Hold Dodge in the air to float down slowly. *A keepsake, three roads on.*
- **The Left Shoe**: You can roll once in the air. *A keepsake, three roads on.*
- **A Stopped Watch**: Go on holding a full charge for one more second, and it does double. *Lying about, four roads on.*
- **A Pinch of Dust**: Flicker can do each thing twice before she has to rest. *Lying about, four roads on.*
- **A Drawing of a Bear**: Stand still for a second in a fight, and the next hit does nothing to you. *A keepsake, four roads on.*
- **A Bed Spring**: Land a slam on somebody and you bounce. Slam again. *Slam often enough.*
- **A Snow Globe**: Your third swing is cold. Twice, and they freeze. *Break somebody who is frozen.*
- **A Paper Boat**: Once a fight, when you are nearly done for, everybody else slows right down. *Dodge at the last moment, fifty times.*
- **A Glass Eye**: You hit twice as hard. So does everybody else. *Beat one of the five old things.*
- **Odd Laces**: Change weapon in a fight, and the first hit is always critical. *Learn something new with two weapons.*

## Held to
- `tests/mastery.test.ts` and `tests/charms.test.ts`: every move and charm does what its own line says, and nothing without it.
- No charge may do more than 1.35 times the ordinary one to a single standing target.
- No pick or charm may make mashing win. Mind the Step did, and was cut to under half.
