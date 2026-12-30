function beats(rows) {
  return rows.map(([text, what, example]) => ({ text, what, example }));
}

export const HOLIDAY_GENERAL_TROPES = beats([
  [
    'Countdown to celebration',
    'A fixed holiday deadline drives the plot.',
    'The characters have until the celebration begins to finish their plan.',
  ],
  [
    'Race home for the holiday',
    'Someone makes a difficult trip to reach a holiday gathering.',
    'A missed connection sends a character racing across town to make dinner.',
  ],
  [
    'Travel plans fall apart',
    'A holiday trip is disrupted by a series of setbacks.',
    'A canceled flight leaves the family searching for another way home.',
  ],
  [
    'Weather strands the guests',
    'Bad weather traps people together for the holiday.',
    'A storm closes the roads just as the relatives arrive.',
  ],
  [
    'Unexpected guest arrives',
    'An unplanned visitor changes the holiday gathering.',
    'A last-minute guest appears with nowhere else to go.',
  ],
  [
    'Relatives share a house',
    'Family members with different habits are forced together.',
    'Two feuding relatives end up sharing the same guest room.',
  ],
  [
    'Estranged relative returns',
    'Someone who has been absent comes home for the holiday.',
    'A sibling who left years ago walks in before the meal.',
  ],
  [
    'Tradition at risk',
    'A familiar holiday custom may not happen this year.',
    'The town learns its annual celebration has lost its venue.',
  ],
  [
    'Forgotten tradition revived',
    'Someone brings back a holiday custom everyone had abandoned.',
    'An old family recipe becomes the centerpiece of the gathering.',
  ],
  [
    'Newcomer joins family gathering',
    'A new partner or friend is introduced to the family holiday.',
    'A nervous first-time guest tries to remember everyone’s names.',
  ],
  [
    'Host demands a perfect holiday',
    'A host tries to control every detail of the celebration.',
    'The host keeps rearranging the table while guests are already arriving.',
  ],
  [
    'Meal goes wrong',
    'A problem threatens the meal everyone planned around.',
    'The main dish is ruined minutes before the guests sit down.',
  ],
  [
    'Key ingredient goes missing',
    'A missing item puts a holiday recipe or tradition in jeopardy.',
    'Someone discovers the special spice is not in the pantry.',
  ],
  [
    'Dinner seating sparks a feud',
    'Where people sit brings an old disagreement to the surface.',
    'Two relatives refuse to sit beside each other at the table.',
  ],
  [
    'Two holiday plans collide',
    'Competing celebrations force a character to choose where to be.',
    'A work party and a family dinner are scheduled for the same night.',
  ],
  [
    'Gift exchange mix-up',
    'A present reaches the wrong person or is mistaken for another gift.',
    'Two identical packages are swapped before they are opened.',
  ],
  [
    'Quest for perfect present',
    'Someone searches urgently for a meaningful holiday gift.',
    'The last-minute shopper visits every store for one specific item.',
  ],
  [
    'Handmade gift means more',
    'A personal, handmade present matters more than an expensive one.',
    'A child gives a stitched-together keepsake that moves the whole family.',
  ],
  [
    'Secret admirer revealed',
    'An anonymous holiday message or gift exposes a hidden crush.',
    'A card’s handwriting gives away who sent it.',
  ],
  [
    'Romance gets a holiday deadline',
    'A seasonal event gives a new relationship a short window to begin.',
    'Two people agree to meet again before the holiday trip ends.',
  ],
  [
    'Public proposal goes sideways',
    'A holiday proposal does not unfold as planned.',
    'The ring slips out of the box during the family toast.',
  ],
  [
    'Office party brings rivals together',
    'A workplace celebration forces competitors to cooperate.',
    'Two coworkers are assigned to organize the same party.',
  ],
  [
    'Community celebration needs saving',
    'Neighbors unite to keep a public holiday event from being canceled.',
    'The town pitches in after the event’s power fails.',
  ],
  [
    'Pageant needs a stand-in',
    'A last-minute replacement steps into a holiday performance.',
    'A reluctant parent takes the stage when the lead actor is absent.',
  ],
  [
    'Decorations cause a disaster',
    'Holiday decorations create an unexpected practical problem.',
    'A tangled string of lights brings the whole decorating crew down.',
  ],
  [
    'Lights fail before celebration',
    'A lighting failure threatens a holiday display or gathering.',
    'The tree goes dark just as the guests arrive.',
  ],
  [
    'Local holiday legend resurfaces',
    'A seasonal legend becomes part of the characters’ real problem.',
    'A story about a mysterious visitor starts matching what the family sees.',
  ],
  [
    'Cynic rediscovers holiday spirit',
    'A skeptical character begins to value the holiday or its traditions.',
    'Someone who mocked the celebration volunteers to help save it.',
  ],
  [
    'Work threatens family plans',
    'A job or business obligation interferes with a holiday commitment.',
    'A manager calls the lead back in just before the family meal.',
  ],
  [
    'Shop stays open on holiday',
    'A business decision creates conflict over working through the holiday.',
    'Employees organize a way to close the store for the celebration.',
  ],
  [
    'Volunteer saves celebration',
    'A character gives up personal time to help a holiday event succeed.',
    'A neighbor steps in to cook when the organizer falls ill.',
  ],
  [
    'Charity drive falls short',
    'A holiday donation effort is at risk of missing its goal.',
    'The volunteers find the collection box nearly empty on the final day.',
  ],
  [
    'Small act sparks holiday miracle',
    'An unexpected act of kindness changes the course of the celebration.',
    'A stranger returns a lost keepsake and reconnects two relatives.',
  ],
  [
    'A wish changes the plan',
    'A wish or heartfelt hope sets an unusual chain of events in motion.',
    'A child’s holiday wish is granted in a way no one expected.',
  ],
  [
    'Magic bends holiday rules',
    'A supernatural or fantastical event disrupts an ordinary holiday.',
    'A magical visitor gives the family one night to make things right.',
  ],
  [
    'Memory shapes the celebration',
    'A remembrance of someone absent affects how the holiday is observed.',
    'The family sets an extra place in honor of someone they miss.',
  ],
  [
    'First holiday after a loss',
    'Characters navigate a holiday following a death or major absence.',
    'A familiar tradition feels different without the person who began it.',
  ],
  [
    'Secret comes out at dinner',
    'A hidden truth is revealed during the holiday gathering.',
    'A toast is interrupted when a relative admits why they came home.',
  ],
  [
    'Town unites for celebration',
    'People with different interests cooperate around a holiday event.',
    'Competing neighbors combine their decorations for the town square.',
  ],
  [
    'Wrong turn',
    'A character takes the wrong route while traveling for the holiday.',
    'A shortcut leaves the family lost just before the gathering begins.',
  ],
]);

export const HOLIDAY_TROPES_BY_SUBGENRE = {
  christmas: beats([
    [
      'Santa is spotted in person',
      'A character sees Santa and must convince others it was real.',
      'A child points out Santa crossing the rooftop.',
    ],
    [
      'Last popular toy sells out',
      'A sought-after Christmas gift becomes difficult to find.',
      'The final toy is bought just before the lead reaches the shelf.',
    ],
    [
      'Letter to Santa goes astray',
      'A child’s wish list is lost or delivered to the wrong person.',
      'A letter meant for Santa lands in a stranger’s mailbox.',
    ],
    [
      'Tree refuses to stand',
      'A Christmas tree causes trouble while being set up.',
      'The tree tips over every time someone lets go.',
    ],
    [
      'Ornament carries a memory',
      'A Christmas decoration connects the family to someone or something from the past.',
      'An old ornament reveals who started the family tradition.',
    ],
    [
      'Tree lighting is threatened',
      'A town’s Christmas tree ceremony is in danger of not happening.',
      'The organizer races to repair the lights before the switch-on.',
    ],
    [
      'Carolers reach the wrong house',
      'Christmas carolers unexpectedly interrupt the wrong household.',
      'A rival opens the door to a group singing outside.',
    ],
    [
      'Christmas Eve delivery runs late',
      'A gift or important package must arrive before Christmas morning.',
      'A driver takes a risky shortcut with the final parcel.',
    ],
    [
      'Reindeer disrupts the plan',
      'A reindeer causes an unexpected problem during a Christmas adventure.',
      'A runaway reindeer blocks the road to the village.',
    ],
    [
      'Snowed in on Christmas Eve',
      'Snow traps characters together just before Christmas.',
      'The family abandons the car and walks to a nearby inn.',
    ],
    [
      'Naughty-or-nice list is exposed',
      'A character discovers Santa’s list or fears being judged by it.',
      'A child tries to hide a name after seeing the list.',
    ],
    [
      'Department-store Santa is real',
      'A person dressed as Santa turns out to have genuine Christmas magic.',
      'The mall Santa knows a child’s wish before it is spoken.',
    ],
  ]),
  halloween: beats([
    [
      'Trick-or-treaters arrive early',
      'Costumed children arrive before the household is ready.',
      'The first group knocks while the candy bowl is still empty.',
    ],
    [
      'Candy bowl runs out',
      'A shortage of Halloween candy causes a neighborhood problem.',
      'The last piece is taken while more children are still approaching.',
    ],
    [
      'Costume hides a familiar face',
      'A disguise makes someone unrecognizable to people who know them.',
      'A friend mistakes their closest companion for a stranger.',
    ],
    [
      'Haunted house opens for tours',
      'A frightening attraction becomes the center of the Halloween story.',
      'The tour guide insists the strange noises are part of the show.',
    ],
    [
      'Pumpkin-carving rivalry',
      'Characters compete to create the best jack-o’-lantern.',
      'A carefully carved pumpkin is accidentally smashed before judging.',
    ],
    [
      'Mask will not come off',
      'A Halloween mask becomes impossible or dangerous to remove.',
      'The character pulls at the mask as it tightens in place.',
    ],
    [
      'Trick-or-treating is banned',
      'An authority figure tries to stop a neighborhood Halloween tradition.',
      'Children organize a safe route after the town cancels the event.',
    ],
    [
      'Candy is switched',
      'Halloween treats are mixed up, stolen, or tampered with.',
      'A child finds a strange note inside a candy bag.',
    ],
    [
      'Monster appears at costume party',
      'A real creature is mistaken for a party guest in costume.',
      'The guests compliment the monster’s unusually convincing makeup.',
    ],
    [
      'Halloween dare goes too far',
      'A prank or dare creates a real threat on Halloween night.',
      'The group enters the supposedly abandoned house to prove a point.',
    ],
    [
      'Haunted attraction traps guests',
      'Visitors become stuck inside a Halloween maze or haunted house.',
      'The emergency exit leads back into the same corridor.',
    ],
    [
      'Last house is actually haunted',
      'A final trick-or-treat stop turns out to be genuinely supernatural.',
      'The porch light turns on at a house everyone thought was empty.',
    ],
  ]),
  'valentines-day': beats([
    [
      'Wrong date shows up',
      'A mix-up sends an unexpected person to a Valentine’s date.',
      'Two people arrive at the same table expecting different partners.',
    ],
    [
      'Secret valentine is misdelivered',
      'An anonymous Valentine reaches the wrong recipient.',
      'A love note is opened by the person it was meant to avoid.',
    ],
    [
      'Roses reach the wrong door',
      'A romantic flower delivery causes confusion between neighbors.',
      'A bouquet prompts the wrong person to plan a date.',
    ],
    [
      'Blind date becomes a setup',
      'A Valentine’s blind date is revealed to have been arranged for another reason.',
      'The matchmaker admits both dates were invited to the same restaurant.',
    ],
    [
      'Anti-Valentine event is planned',
      'Someone organizes a celebration for people who dislike the holiday.',
      'The anti-Valentine party becomes unexpectedly romantic.',
    ],
    [
      'Cupid meddles in the romance',
      'A matchmaker, playful Cupid, or coincidence interferes with a relationship.',
      'A series of mistaken messages pushes two people together.',
    ],
    [
      'Love letter found by rival',
      'A private Valentine message is discovered by someone competing for affection.',
      'A rival reads the note before it reaches its recipient.',
    ],
    [
      'Romantic gesture goes public',
      'A private declaration of love becomes a public spectacle.',
      'A restaurant announcement reveals a surprise proposal.',
    ],
    [
      'Two dates booked for one night',
      'A character accidentally makes overlapping Valentine’s plans.',
      'A reservation mix-up forces the lead to dash between restaurants.',
    ],
    [
      'Couple reunites at the dance',
      'A Valentine’s dance brings former partners back together.',
      'Two exes are paired for the evening’s final song.',
    ],
    [
      'Valentine dance is interrupted',
      'An event or performance is disrupted during the celebration.',
      'The music cuts out just as the couple reaches the floor.',
    ],
    [
      'Proposal hidden in chocolates',
      'A ring or message is concealed in a Valentine’s gift.',
      'The recipient finds a note beneath the last chocolate.',
    ],
  ]),
  'new-years-eve': beats([
    [
      'Midnight kiss is missed',
      'A planned New Year’s kiss fails to happen at midnight.',
      'The countdown ends while the couple is stuck in different rooms.',
    ],
    [
      'Ball drop is sabotaged',
      'A New Year’s countdown event is threatened by deliberate interference.',
      'The organizers discover the mechanism has been tampered with.',
    ],
    [
      'Resolution breaks before midnight',
      'A character fails at a New Year’s resolution before the new year begins.',
      'The lead gives in to an old habit during the party.',
    ],
    [
      'Champagne cork causes chaos',
      'A bottle opened for the celebration creates an accident.',
      'The cork knocks over the only copy of the party schedule.',
    ],
    [
      'Fireworks start too early',
      'A premature fireworks display disrupts the countdown.',
      'The sky lights up while everyone is still setting up.',
    ],
    [
      'Time zones confuse the party',
      'A countdown is mistimed because people are celebrating in different time zones.',
      'The host starts the midnight toast an hour early.',
    ],
    [
      'New Year’s Eve masquerade',
      'Masks or disguises complicate a New Year’s party.',
      'Two guests dance together without knowing each other’s identities.',
    ],
    [
      'Auld Lang Syne brings people together',
      'The traditional song prompts a reconciliation or reunion.',
      'Former friends join hands as the song begins.',
    ],
    [
      'Midnight deadline to reconcile',
      'Characters must make peace before the new year starts.',
      'A sibling reaches the party just before the countdown ends.',
    ],
    [
      'New Year repeats itself',
      'A character relives New Year’s Eve or the same countdown.',
      'The same party conversation starts again after midnight.',
    ],
    [
      'Countdown gets stuck',
      'A technical or magical problem prevents the clock from reaching midnight.',
      'The display freezes with seconds left to go.',
    ],
    [
      'Strangers share a midnight kiss',
      'Two people who just met kiss as the new year begins.',
      'A crowd pushes two strangers together during the countdown.',
    ],
  ]),
  thanksgiving: beats([
    [
      'Turkey is still frozen',
      'The Thanksgiving turkey is not ready when the meal is due.',
      'The cook discovers the bird is frozen solid on Thanksgiving morning.',
    ],
    [
      'Turkey gets burned',
      'The main dish is ruined during Thanksgiving preparations.',
      'Smoke fills the kitchen just as guests arrive.',
    ],
    [
      'Dinner falls behind schedule',
      'A Thanksgiving meal is delayed by a series of mishaps.',
      'Every side dish needs the oven at the same time.',
    ],
    [
      'Family argues over carving',
      'A disagreement breaks out over who should carve or serve the turkey.',
      'Two relatives reach for the carving knife at once.',
    ],
    [
      'Football divides the family',
      'A Thanksgiving football game fuels rivalry among relatives.',
      'The family’s teams score during the dinner toast.',
    ],
    [
      'Thanksgiving parade mishap',
      'A parade float or balloon creates trouble during the holiday.',
      'A giant balloon breaks loose and blocks the route.',
    ],
    [
      'Guests are snowed in',
      'Bad weather keeps Thanksgiving guests from leaving.',
      'The relatives wake to find the road covered in snow.',
    ],
    [
      'Host invites an ex',
      'An ex-partner unexpectedly attends Thanksgiving dinner.',
      'The host opens the door to someone the family thought was gone.',
    ],
    [
      'Missing pie must be found',
      'A Thanksgiving dessert disappears before it can be served.',
      'The family retraces the delivery route to find the pie.',
    ],
    [
      'Last-minute seating crisis',
      'A change in the guest list creates a Thanksgiving table problem.',
      'An extra guest arrives after the table is already set.',
    ],
    [
      'Turkey escapes the kitchen',
      'A live or prepared turkey gets loose during the holiday.',
      'The family chases the bird through the backyard.',
    ],
    [
      'Takeout saves Thanksgiving',
      'A failed meal is rescued with food ordered from elsewhere.',
      'The family turns a delivery order into an improvised feast.',
    ],
  ]),
  easter: beats([
    [
      'Egg hunt clue reveals a secret',
      'A clue in an Easter egg hunt leads to hidden information.',
      'A child follows the clues to a family keepsake.',
    ],
    [
      'Easter basket is mixed up',
      'A basket of Easter treats reaches the wrong person.',
      'Two children discover they have each other’s baskets.',
    ],
    [
      'Message hidden in a painted egg',
      'A decorated Easter egg contains a note or clue.',
      'A cracked eggshell reveals a message inside.',
    ],
    [
      'Easter Bunny goes missing',
      'A person in the Easter Bunny costume disappears before an event.',
      'The parade cannot begin because the mascot is gone.',
    ],
    [
      'The Easter Bunny is real',
      'A character encounters evidence that the Easter Bunny exists.',
      'A child finds giant pawprints beside the basket.',
    ],
    [
      'Chocolate bunny melts',
      'A chocolate Easter treat is damaged at the worst time.',
      'The bunny melts in the car before the family arrives.',
    ],
    [
      'Egg roll turns competitive',
      'A traditional egg-rolling activity becomes a heated contest.',
      'Two rivals race their eggs down the same hill.',
    ],
    [
      'Spring pageant needs a miracle',
      'An Easter or spring performance is in danger of falling apart.',
      'A missing costume forces a last-minute rewrite.',
    ],
    [
      'Sunday-best outfit gets ruined',
      'A carefully chosen Easter outfit is spoiled before the celebration.',
      'A splash of paint lands on the white clothes.',
    ],
    [
      'Church bells mark a turning point',
      'An Easter service or its bells frames an important story moment.',
      'The bells ring as the family reaches a decision.',
    ],
    [
      'Hidden eggs reveal a family secret',
      'A long-hidden truth is uncovered during an Easter egg hunt.',
      'The final egg contains a note from a relative.',
    ],
    [
      'Easter bonnet contest',
      'Characters compete in a festive Easter hat contest.',
      'A handmade bonnet loses a decoration moments before judging.',
    ],
  ]),
  'st-patricks-day': beats([
    [
      'Leprechaun guards a bargain',
      'A leprechaun offers a deal with an unexpected catch.',
      'The character accepts a wish before hearing the final condition.',
    ],
    [
      'Pot of gold at rainbow’s end',
      'A search for a legendary pot of gold drives the adventure.',
      'The map ends at a rainbow no one can reach.',
    ],
    [
      'Shamrock brings questionable luck',
      'A shamrock appears to change someone’s luck, for better or worse.',
      'A lucky streak turns into a chain of improbable mishaps.',
    ],
    [
      'Everyone is dressed in green',
      'A character is caught without green on St. Patrick’s Day.',
      'The lead borrows a green scarf to avoid being pinched.',
    ],
    [
      'Green beer turns things strange',
      'A St. Patrick’s Day drink causes an unexpected effect.',
      'The drink glows after the first toast.',
    ],
    [
      'Parade route goes wrong',
      'A St. Patrick’s Day parade is sent off course.',
      'The lead float turns onto the wrong street.',
    ],
    [
      'Pub hosts a rowdy reunion',
      'A St. Patrick’s Day gathering brings old friends together.',
      'Former bandmates meet again at the neighborhood pub.',
    ],
    [
      'Irish folklore proves true',
      'A legend or supernatural creature from Irish folklore appears.',
      'A character recognizes a warning from an old story.',
    ],
    [
      'Leprechaun wish backfires',
      'A wish granted by a leprechaun creates an unintended problem.',
      'The wish for riches fills the house with useless coins.',
    ],
    [
      'Gold is mistaken for treasure',
      'A valuable-looking object sparks a mistaken treasure hunt.',
      'The group follows a trail of coins to an unexpected source.',
    ],
    [
      'Festival needs saving',
      'A local St. Patrick’s Day celebration is at risk of cancellation.',
      'Neighbors rebuild the parade float overnight.',
    ],
    [
      'Luck runs out at midnight',
      'A lucky streak ends as the holiday celebration winds down.',
      'The final coin flips the wrong way just before midnight.',
    ],
  ]),
  hanukkah: beats([
    [
      'Menorah candles mark passing nights',
      'The menorah’s candles mark time across Hanukkah.',
      'The family gathers to light another candle after a long day.',
    ],
    [
      'An extra candle is lit',
      'A candle is added in remembrance, welcome, or celebration.',
      'The family makes room for one more candle at the window.',
    ],
    [
      'Dreidel game raises the stakes',
      'A friendly dreidel game becomes unexpectedly competitive.',
      'The last chocolate gelt is put into the center of the table.',
    ],
    [
      'Latkes start a kitchen rivalry',
      'A disagreement over latkes turns into a cooking contest.',
      'Two relatives insist their recipe is the only authentic one.',
    ],
    [
      'Gift given each night',
      'A series of nightly gifts becomes part of the family’s celebration.',
      'A child tries to guess what will be unwrapped tomorrow.',
    ],
    [
      'Menorah goes missing',
      'The menorah cannot be found before the candle lighting.',
      'Everyone searches the house for the family heirloom.',
    ],
    [
      'Hanukkah falls during a crisis',
      'A family tries to preserve its celebration during a difficult event.',
      'The group lights candles together after the power is lost.',
    ],
    [
      'Family recipe is guarded',
      'A traditional Hanukkah recipe is treated as a treasured secret.',
      'A grandparent finally shares the recipe with a grandchild.',
    ],
    [
      'Snowstorm brings everyone home',
      'Winter weather gathers the family together for Hanukkah.',
      'Relatives arrive unexpectedly after the roads close.',
    ],
    [
      'Child asks about the tradition',
      'A child’s question leads to a story about Hanukkah customs.',
      'A grandparent explains the meaning behind the nightly lighting.',
    ],
    [
      'Community celebration is threatened',
      'A public Hanukkah gathering faces a last-minute obstacle.',
      'Neighbors find a safe place to hold the candle lighting.',
    ],
    [
      'Menorah is passed down',
      'A menorah connects generations of a family.',
      'A parent gives a child the menorah used by their grandparents.',
    ],
  ]),
  'independence-day': beats([
    [
      'Fireworks show is threatened',
      'A problem puts the town’s Fourth of July fireworks at risk.',
      'The display’s launch equipment fails before sunset.',
    ],
    [
      'Fireworks malfunction early',
      'Fireworks start before the planned celebration.',
      'A stray spark sets off the first rocket during setup.',
    ],
    [
      'Parade float falls apart',
      'A Fourth of July parade entry breaks down on the route.',
      'The float’s centerpiece rolls into the street.',
    ],
    [
      'Town picnic is canceled',
      'A local Independence Day picnic loses its venue or supplies.',
      'The park closes just as the crowd arrives.',
    ],
    [
      'Flag ceremony goes sideways',
      'A formal flag-raising or patriotic ceremony is disrupted.',
      'The flag catches on the pole in front of the audience.',
    ],
    [
      'Barbecue contest sparks rivalry',
      'A Fourth of July cookout becomes a competitive food contest.',
      'The judges cannot agree whose ribs should win.',
    ],
    [
      'Marching band loses its route',
      'A band or parade group gets lost during the celebration.',
      'The musicians arrive at the wrong end of town.',
    ],
    [
      'Fireworks reveal a secret',
      'The fireworks display exposes a hidden message or surprise.',
      'A pattern in the sky points everyone toward the old pier.',
    ],
    [
      'Fireworks ban divides the town',
      'Neighbors disagree about whether fireworks should be allowed.',
      'The organizers debate safety after a close call.',
    ],
    [
      'Reunion at the town square',
      'A Fourth of July gathering reunites people who have been apart.',
      'Former classmates meet again during the annual concert.',
    ],
    [
      'Declaration read aloud',
      'A reading of the Declaration of Independence anchors the celebration.',
      'A nervous child takes the microphone for the annual reading.',
    ],
    [
      'Aliens arrive on July Fourth',
      'An otherworldly threat interrupts the Independence Day celebration.',
      'The fireworks stop as an enormous ship appears overhead.',
    ],
  ]),
  'lunar-new-year': beats([
    [
      'Red envelope is unexpectedly empty',
      'A red envelope creates a surprise during the Lunar New Year gathering.',
      'A child opens the envelope and finds a cryptic note instead of money.',
    ],
    [
      'Lunar New Year reunion dinner',
      'A reunion meal brings relatives together for the new year.',
      'A late-arriving family member interrupts the first toast.',
    ],
    [
      'Lion dance loses its lead',
      'A missing performer threatens the Lunar New Year lion dance.',
      'The troupe searches for a replacement just before the parade.',
    ],
    [
      'Travel rush threatens the reunion',
      'Travel delays make it difficult for relatives to get home for the holiday.',
      'A canceled train leaves the family racing for another route.',
    ],
    [
      'Spring cleaning uncovers a secret',
      'Preparing the home for the new year reveals something hidden.',
      'A box moved during cleaning contains an old family letter.',
    ],
    [
      'Zodiac prediction changes the plan',
      'A zodiac reading influences a character’s new-year decision.',
      'A prediction convinces the lead to reconsider a risky trip.',
    ],
    [
      'Firecracker ban causes trouble',
      'A restriction on firecrackers changes the neighborhood celebration.',
      'The organizers improvise a quieter way to welcome the new year.',
    ],
    [
      'Lucky dish goes missing',
      'A symbolic Lunar New Year food disappears before the reunion meal.',
      'The family searches for the missing dumplings before guests arrive.',
    ],
    [
      'Ancestor altar needs restoring',
      'A family prepares a remembrance space for the holiday.',
      'A child helps repair the altar before relatives arrive.',
    ],
    [
      'Red envelope is misdelivered',
      'A red envelope reaches the wrong recipient and causes confusion.',
      'The envelope is returned after a neighbor opens it by mistake.',
    ],
    [
      'Family tradition is passed down',
      'An older relative teaches a new generation a Lunar New Year custom.',
      'A grandparent shows a child how to prepare the doorway.',
    ],
    [
      'New year begins with a reunion',
      'A family reunion lands at the heart of the holiday story.',
      'The relatives arrive from different cities just before midnight.',
    ],
  ]),
};
