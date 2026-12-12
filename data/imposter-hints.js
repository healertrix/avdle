// Imposter: one hint word for every secret word. Only the imposter sees it (when hints are on).
// It points near the word without giving it away: "Cricket" -> "Wicket", "Eiffel Tower" -> "Iron".
// One line per word: "Secret word|Hint". Shared by the browser and the room server.
(function (W) {
  const RAW = `
Shah Rukh Khan|Romance
Amitabh Bachchan|Baritone
Salman Khan|Muscles
Aamir Khan|Perfectionist
Akshay Kumar|Stunts
Hrithik Roshan|Dance
Ranveer Singh|Energy
Ranbir Kapoor|Family
Deepika Padukone|Badminton
Priyanka Chopra|Hollywood
Alia Bhatt|Gangubai
Katrina Kaif|London
Kareena Kapoor|Geet
Madhuri Dixit|Smile
Sridevi|Chandni
Rajinikanth|Style
Prabhas|Epic
Allu Arjun|Swag
Kamal Haasan|Versatile
Sachin Tendulkar|Century
Virat Kohli|Chase
MS Dhoni|Helicopter
Rohit Sharma|Hitman
Jasprit Bumrah|Yorker
Kapil Dev|1983
Yuvraj Singh|Sixes
Sourav Ganguly|Dada
Neeraj Chopra|Javelin
PV Sindhu|Shuttle
Mary Kom|Gloves
Saina Nehwal|Racquet
Milkha Singh|Track
Dhyan Chand|Stick
Sunil Chhetri|Goals
Mahatma Gandhi|Charkha
Bhagat Singh|Revolution
Subhas Chandra Bose|Netaji
Jawaharlal Nehru|Rose
B. R. Ambedkar|Constitution
Sardar Patel|Unity
APJ Abdul Kalam|Missile
Swami Vivekananda|Chicago
Rabindranath Tagore|Anthem
Mother Teresa|Kolkata
Kalpana Chawla|Space
CV Raman|Light
Ratan Tata|Nano
Sundar Pichai|Search
Lata Mangeshkar|Nightingale
Kishore Kumar|Yodel
Mohammed Rafi|Melody
AR Rahman|Oscar
Arijit Singh|Heartbreak
Shreya Ghoshal|Playback
Sonu Nigam|Concert
Diljit Dosanjh|Punjab
Zakir Hussain|Tabla
Kapil Sharma|Laughter
Bhuvan Bam|Vines
CarryMinati|Roast
Chhatrapati Shivaji|Fort
Rani Lakshmibai|Jhansi
Akbar|Mughal
Ashoka|Pillar
Shubman Gill|Opener
Hardik Pandya|Allrounder
Rishabh Pant|Wicketkeeper
Smriti Mandhana|Left-hander
Mithali Raj|Captain
Viswanathan Anand|Grandmaster
Abhinav Bindra|Rifle
Sushil Kumar|Mat
Sania Mirza|Doubles
Leander Paes|Volley
Vijay|Thalapathy
Mahesh Babu|Tollywood
Jr NTR|Naatu
Ram Charan|Mega
Vicky Kaushal|Uri
Kartik Aaryan|Monologue
Ayushmann Khurrana|Quirky
Shraddha Kapoor|Stree
Kiara Advani|Wedding
Anushka Sharma|Cricketer
Rani Mukerji|Mardaani
Kajol|Laugh
Rekha|Mystery
Dharmendra|He-Man
Raj Kapoor|Showman
Guru Dutt|Classic
Asha Bhosle|Versatile
Neha Kakkar|Remix
Badshah|Rap
Yo Yo Honey Singh|Party
Atif Aslam|Pakistan
Sidhu Moose Wala|Legend
Rahul Dravid|Wall
Anil Kumble|Spin
Harbhajan Singh|Turbanator
Virender Sehwag|Boundary
Gautam Gambhir|Final
Ravindra Jadeja|Sword
Suryakumar Yadav|Scoop
Sarojini Naidu|Poetess
Indira Gandhi|Emergency
Rajiv Gandhi|Computers
Lal Bahadur Shastri|Farmer
Atal Bihari Vajpayee|Poet
Mukesh Ambani|Antilia
Gautam Adani|Ports
Azim Premji|Charity
Narayana Murthy|Infosys
Sudha Murty|Author
Satya Nadella|Windows
Ruskin Bond|Mussoorie
Chetan Bhagat|Novel
Satyajit Ray|Director
Raja Ravi Varma|Painter
Tipu Sultan|Tiger
Prithviraj Chauhan|Archer
Maharana Pratap|Horse
Chanakya|Strategy
Aryabhata|Zero
Ramanujan|Numbers
Taylor Swift|Eras
Cristiano Ronaldo|Siuuu
Lionel Messi|Argentina
Elon Musk|Mars
Barack Obama|President
Albert Einstein|Relativity
Michael Jackson|Moonwalk
Leonardo DiCaprio|Iceberg
Tom Cruise|Stunts
Oprah Winfrey|Talk show
Beyoncé|Queen
Shakira|Hips
Usain Bolt|Lightning
Roger Federer|Wimbledon
Serena Williams|Grand Slam
Bill Gates|Software
Steve Jobs|Turtleneck
Mark Zuckerberg|Social
Queen Elizabeth II|Crown
Charlie Chaplin|Silent
Dwayne Johnson|Eyebrow
Keanu Reeves|Matrix
Will Smith|Slap
Jackie Chan|Kung fu
Bruce Lee|Nunchucks
Lady Gaga|Costume
Ed Sheeran|Ginger
Justin Bieber|Baby
BTS|Army
Eminem|Rap
Rihanna|Umbrella
Kim Kardashian|Reality
Pelé|Brazil
Diego Maradona|Hand
Muhammad Ali|Butterfly
Michael Jordan|Sneakers
LeBron James|Dunk
Tiger Woods|Golf
Neymar|Dive
Kylian Mbappé|Speed
William Shakespeare|Plays
Leonardo da Vinci|Mona Lisa
Napoleon|Short
Cleopatra|Egypt
Isaac Newton|Apple
Marie Curie|Radium
Nelson Mandela|Prison
Martin Luther King Jr.|Dream
Walt Disney|Mouse
J.K. Rowling|Wizard
MrBeast|Giveaway
Selena Gomez|Disney
Donald Trump|Wall
Pope Francis|Vatican
Dalai Lama|Tibet
Stephen Hawking|Black hole
Thomas Edison|Bulb
Adele|Hello
Bob Marley|Reggae
Sholay|Gabbar
Dilwale Dulhania Le Jayenge|Train
3 Idiots|Engineering
Lagaan|Tax
Dangal|Wrestling
PK|Alien
Baahubali|Kattappa
RRR|Friendship
KGF|Gold
Pushpa|Sandalwood
Kabhi Khushi Kabhie Gham|Family
Zindagi Na Milegi Dobara|Spain
Gangs of Wasseypur|Revenge
Hera Pheri|Babu bhaiya
Munna Bhai MBBS|Jhappi
Jab We Met|Train
Andhadhun|Piano
Gully Boy|Rap
Chak De! India|Hockey
Taare Zameen Par|Dyslexia
Kuch Kuch Hota Hai|Friendship
Dil Chahta Hai|Goa
Rang De Basanti|Rebellion
Mughal-e-Azam|Anarkali
Jawan|Bald
Pathaan|Spy
Animal|Violence
Stree|Ghost
Queen|Honeymoon
Barfi!|Mute
Kaun Banega Crorepati|Lifeline
Bigg Boss|House
Taarak Mehta Ka Ooltah Chashmah|Society
Shaktimaan|Hero
CID|Door
Mahabharat|War
Ramayan|Exile
Sacred Games|Netflix
Mirzapur|Guns
Panchayat|Village
Kota Factory|Coaching
The Family Man|Agent
Chhota Bheem|Laddoo
Indian Idol|Singing
Shark Tank India|Investor
Roadies|Tasks
Doordarshan|Antenna
Krrish|Mask
Om Shanti Om|Rebirth
Kal Ho Naa Ho|New York
Devdas|Paro
Bajrangi Bhaijaan|Border
Sultan|Wrestler
War|Chase
Tiger Zinda Hai|Agent
Golmaal|Comedy
Housefull|Confusion
Welcome|Gangster
Dhoom|Bikes
Don|Mafia
Singham|Police
Drishyam|Alibi
Bhool Bhulaiyaa|Haveli
Kantara|Forest
Swades|NASA
Rockstar|Guitar
Yeh Jawaani Hai Deewani|Trek
Kabir Singh|Surgeon
Uri|Strike
Bhaag Milkha Bhaag|Runner
MS Dhoni: The Untold Story|Biopic
83|World Cup
Fukrey|Lottery
Dil Se|Train
Border|Tanks
Mother India|Plough
Anand|Cancer
Deewaar|Brothers
Zanjeer|Inspector
Kabhi Alvida Naa Kehna|Affair
Koi Mil Gaya|Jadoo
Kahaani|Kolkata
Tumbbad|Treasure
Laapataa Ladies|Veil
12th Fail|Exam
Scam 1992|Stocks
Aashram|Baba
Anupamaa|Housewife
Naagin|Snake
Kapil Sharma Show|Guests
MTV Splitsvilla|Dating
Titanic|Ship
Avatar|Blue
The Avengers|Team
Frozen|Snow
The Lion King|Pride
Harry Potter|Wand
Jurassic Park|Dinosaur
Star Wars|Galaxy
Spider-Man|Web
The Dark Knight|Joker
Inception|Dream
Interstellar|Wormhole
Toy Story|Cowboy
Finding Nemo|Ocean
Shrek|Swamp
Home Alone|Burglars
The Godfather|Mafia
Jaws|Beach
Rocky|Steps
The Matrix|Pill
Fast and Furious|Family
Mission: Impossible|Mask
James Bond|Martini
Pirates of the Caribbean|Rum
The Lord of the Rings|Hobbits
Kung Fu Panda|Noodles
Minions|Banana
Barbie|Pink
Oppenheimer|Bomb
Joker|Stairs
Black Panther|Wakanda
Iron Man|Suit
Coco|Guitar
Up|Balloons
Cars|Race
Madagascar|Zoo
Ice Age|Acorn
Despicable Me|Villain
Transformers|Robots
King Kong|Ape
Godzilla|Monster
Top Gun|Jets
Gladiator|Arena
Forrest Gump|Chocolates
The Jungle Book|Wolves
Aladdin|Lamp
Beauty and the Beast|Rose
Moana|Island
Encanto|Family
Inside Out|Feelings
Friends|Coffee
Money Heist|Masks
Squid Game|Debt
Stranger Things|Upside
Game of Thrones|Dragons
Breaking Bad|Chemistry
The Office|Paper
Wednesday|School
Sherlock|Detective
Mr. Bean|Teddy
The Simpsons|Yellow
Tom and Jerry|Chase
Pokémon|Catch
Doraemon|Gadgets
Superman|Cape
Batman|Gotham
Captain America|Shield
Thor|Hammer
Hulk|Green
Wonder Woman|Lasso
Black Widow|Spy
Doctor Strange|Magic
Nobita|Lazy
Shinchan|Naughty
Motu Patlu|Samosa
Tom|Cat
Jerry|Cheese
Mickey Mouse|Ears
Donald Duck|Sailor
Bugs Bunny|Carrot
Scooby-Doo|Snacks
Pikachu|Electric
Mario|Plumber
Sonic|Rings
SpongeBob|Pineapple
Elsa|Ice
Simba|Cub
Oggy|Cockroaches
Popeye|Spinach
Pink Panther|Sneaky
Garfield|Lasagna
Winnie the Pooh|Honey
Peppa Pig|Puddles
Darth Vader|Breathing
Yoda|Wise
Groot|Tree
Deadpool|Jokes
Thanos|Snap
Ben 10|Watch
Power Rangers|Colours
Goku|Saiyan
Naruto|Ninja
Jack Sparrow|Captain
Sherlock Holmes|Pipe
Dracula|Fangs
Santa Claus|Gifts
Cinderella|Slipper
Rapunzel|Hair
Pinocchio|Nose
Captain Jack|Pirate
Minion|Goggles
Buzz Lightyear|Infinity
Woody|Sheriff
Nemo|Fin
Biryani|Rice
Samosa|Triangle
Pani puri|Crunch
Masala dosa|Crispy
Idli|Steamed
Vada pav|Mumbai
Butter chicken|Creamy
Paneer tikka|Skewer
Chole bhature|Puffy
Rajma chawal|Sunday
Jalebi|Spiral
Gulab jamun|Syrup
Rasgulla|Spongy
Kheer|Milk
Gajar ka halwa|Winter
Pav bhaji|Butter
Poha|Breakfast
Upma|Semolina
Dhokla|Gujarat
Khichdi|Comfort
Momos|Dumpling
Maggi|Two minutes
Masala chai|Kettle
Lassi|Glass
Kulfi|Stick
Aloo paratha|Stuffed
Butter naan|Tandoor
Dal makhani|Black
Bhel puri|Beach
Kachori|Flaky
Besan laddoo|Round
Kaju barfi|Diamond
Rasmalai|Saffron
Thali|Platter
Mango pickle|Oil
Papad|Crack
Aloo tikki chaat|Patty
Filter coffee|Tumbler
Nimbu pani|Summer
Modak|Ganesh
Litti chokha|Bihar
Appam|Lacy
Sambar|Lentils
Rogan josh|Kashmir
Tandoori chicken|Red
Malai kofta|Balls
Sev puri|Crunchy
Mysore pak|Ghee
Falooda|Noodles
Pulao|Peas
Kadhi chawal|Yogurt
Baingan bharta|Smoky
Sarson ka saag|Greens
Makki ki roti|Corn
Dum aloo|Potatoes
Hyderabadi haleem|Ramzan
Nihari|Slow
Seekh kebab|Grill
Galouti kebab|Melt
Fish curry|Coast
Prawn curry|Shells
Chicken 65|Spicy
Gobi manchurian|Indo-Chinese
Hakka noodles|Wok
Chilli paneer|Capsicum
Uttapam|Thick
Medu vada|Hole
Rava dosa|Lacy
Puri bhaji|Fried
Misal pav|Fiery
Dabeli|Kutch
Thepla|Travel
Khakhra|Crisp
Shrikhand|Hung curd
Basundi|Thick milk
Peda|Mathura
Sandesh|Bengal
Mishti doi|Clay pot
Ghevar|Honeycomb
Imarti|Orange
Petha|Agra
Soan papdi|Flaky
Chikki|Jaggery
Gol gappe|Water
Raj kachori|Big
Dahi vada|Yogurt
Aloo chaat|Tangy
Samosa chaat|Mashed
Bread pakora|Monsoon
Onion pakora|Rain
Mirchi bajji|Chilli
Banana chips|Kerala
Murukku|Spiral
Coconut chutney|White
Raita|Cool
Curd rice|Cooling
Lemon rice|Yellow
Bisi bele bath|Karnataka
Puran poli|Sweet
Pizza|Slice
Burger|Bun
Sushi|Raw
Pasta|Italy
Tacos|Shell
Ramen|Broth
Fried rice|Wok
Sandwich|Layers
Hot dog|Sausage
French fries|Salt
Donut|Ring
Pancakes|Syrup
Waffles|Grid
Ice cream|Scoop
Chocolate cake|Birthday
Cheesecake|Creamy
Croissant|Buttery
Dumplings|Steam
Shawarma|Wrap
Falafel|Chickpea
Hummus|Dip
Kebab|Skewer
Paella|Pan
Lasagna|Layers
Spaghetti|Strands
Mac and cheese|Elbow
Fried chicken|Bucket
Steak|Rare
Caesar salad|Croutons
Tomato soup|Red
Popcorn|Movies
Nachos|Cheese
Cupcake|Frosting
Brownie|Fudge
Smoothie|Blender
Milkshake|Straw
Cappuccino|Foam
Bubble tea|Pearls
Cornflakes|Bowl
Omelette|Eggs
Garlic bread|Toast
Spring rolls|Crispy
Burrito|Wrap
Pretzel|Knot
Churros|Cinnamon
Apple pie|Crust
Fish and chips|Newspaper
Dim sum|Basket
Peri peri chicken|Portugal
Grilled cheese|Melt
Cotton candy|Fair
Lollipop|Stick
Chocolate bar|Wrapper
Pudding|Wobbly
Biscuits|Dunk
Cookies|Jar
Taj Mahal|Marble
Goa|Beach
Mumbai|Dreams
Delhi|Capital
Jaipur|Pink
Kerala backwaters|Houseboat
Ladakh|Monastery
Varanasi|Ghats
Rishikesh|Yoga
Manali|Snow
Shimla|Toy train
Darjeeling|Tea
Ooty|Hills
Kolkata|Trams
Bengaluru|Startups
Hyderabad|Pearls
Chennai|Marina
Golden Temple|Langar
India Gate|Memorial
Qutub Minar|Tower
Gateway of India|Arch
Red Fort|Flag
Hampi|Ruins
Udaipur|Lakes
Jaisalmer|Sand
Andaman Islands|Scuba
Kashmir|Shikara
Mysore Palace|Lights
Marine Drive|Necklace
Charminar|Minarets
Howrah Bridge|River
Sundarbans|Mangrove
Rann of Kutch|Salt
Statue of Unity|Tallest
Ajanta Caves|Paintings
Konark Sun Temple|Chariot
Meghalaya|Clouds
Munnar|Tea
Puducherry|French
Kanyakumari|Tip
Lotus Temple|Petals
Hawa Mahal|Windows
Mount Abu|Rajasthan
Chandni Chowk|Market
Wankhede Stadium|Cricket
Eden Gardens|Crowd
Eiffel Tower|Iron
Statue of Liberty|Torch
Great Wall of China|Long
Pyramids of Giza|Pharaoh
Colosseum|Gladiators
Big Ben|Clock
Burj Khalifa|Tallest
Sydney Opera House|Shells
Niagara Falls|Water
Mount Everest|Summit
Grand Canyon|Gorge
Machu Picchu|Inca
Times Square|Billboards
Disneyland|Castle
Las Vegas|Casino
Dubai|Desert
Paris|Romance
London|Rain
New York|Taxi
Tokyo|Neon
Singapore|Clean
Bali|Temples
Maldives|Overwater
Switzerland|Alps
Venice|Gondola
Amazon rainforest|Jungle
Sahara Desert|Dunes
Antarctica|Ice
Hollywood|Sign
Leaning Tower of Pisa|Tilt
Christ the Redeemer|Arms
Stonehenge|Stones
Petra|Rock
Angkor Wat|Temple
Golden Gate Bridge|Fog
Mount Fuji|Volcano
Santorini|White
Hawaii|Surf
Iceland|Geyser
Egypt|Nile
Brazil|Carnival
Japan|Sushi
Australia|Outback
Canada|Maple
Russia|Cold
Thailand|Elephants
Nepal|Himalaya
Sri Lanka|Island
Mecca|Pilgrimage
Vatican City|Pope
North Pole|Santa
Bermuda Triangle|Vanish
Auto rickshaw|Three
Mumbai local train|Rush
Dabbawala|Lunch
Chaiwala|Glass
Rangoli|Colours
Kite flying|Manjha
Diwali|Lamps
Holi|Colours
Eid|Moon
Navratri garba|Dandiya
Raksha Bandhan|Thread
Wedding baraat|Horse
Mehendi|Henna
Sangeet night|Songs
Ganesh Chaturthi|Idol
Durga Puja|Pandal
Onam|Boat race
Pongal|Harvest
Lohri|Bonfire
Antakshari|Songs
Carrom|Striker
Kabaddi|Breath
Kho kho|Chase
Gully cricket|Street
Power cut|Inverter
Jugaad|Hack
UPI payment|QR
Parle-G|Biscuit
Amul butter|Girl
Pressure cooker|Whistle
Steel tiffin|Layers
Air cooler|Summer
Joint family|Crowded
Tatkal ticket|Rush
Traffic jam|Honking
Cow on the road|Sacred
Monsoon|Rain
Mango season|Summer
Board exams|Stress
Tuition class|Evening
IIT coaching|Kota
IPL|Auction
Sabzi mandi|Vegetables
Paan shop|Betel
Bargaining|Price
Rickshaw horn|Noise
Fevicol|Glue
Bajaj scooter|Kick
Ambassador car|Classic
Saree|Drape
Kurta pyjama|Cotton
Bindi|Forehead
Dhol|Beat
Shaadi buffet|Plates
Sofa|Cushions
Fridge|Cold
Ceiling fan|Blades
TV remote|Buttons
Toaster|Bread
Kettle|Boil
Iron|Creases
Washing machine|Spin
Broom|Sweep
Mop|Floor
Bucket|Water
Bedsheet|Cotton
Comb|Teeth
Toothpaste|Tube
Soap|Bubbles
Shampoo|Hair
Towel|Dry
Slippers|Feet
Key|Lock
Padlock|Shackle
Wristwatch|Time
Spectacles|Eyes
Phone charger|Cable
Power bank|Battery
Calculator|Sums
Notebook|Pages
Pencil|Lead
Eraser|Mistakes
Stapler|Pins
Lunchbox|School
Water bottle|Sip
Doormat|Welcome
Curtains|Window
Wall clock|Ticking
Calendar|Dates
Plant pot|Soil
Matchbox|Strike
Torch|Beam
Dustbin|Trash
Hammer|Nail
Screwdriver|Twist
Paintbrush|Bristles
Sellotape|Sticky
Glue stick|Paste
Teddy bear|Cuddly
Jigsaw puzzle|Pieces
Mixer grinder|Chutney
Gas stove|Flame
Frying pan|Handle
Rolling pin|Dough
Spoon|Stir
Plate|Dinner
Mug|Handle
Chair|Seat
Table|Legs
Bed|Sleep
Cupboard|Shelves
Bathtub|Soak
Shower|Spray
Light bulb|Switch
Extension cord|Sockets
Wi-Fi router|Signal
Umbrella|Rain
Pillow|Soft
Toothbrush|Bristles
Mirror|Reflection
Bicycle|Pedals
Guitar|Strings
Laptop|Keyboard
Candle|Wax
Ladder|Steps
Backpack|Straps
Sandwich|Bread
Volcano|Lava
Lighthouse|Beam
Rainbow|Colours
Helicopter|Blades
Passport|Travel
Refrigerator|Cold
Balloon|Air
Telescope|Stars
Piano|Keys
Wallet|Cash
Sunglasses|Shade
Elevator|Floors
Fireworks|Sky
Island|Sea
Desert|Sand
Igloo|Ice
Robot|Metal
Castle|King
Pirate ship|Flag
Snowman|Carrot
Popcorn|Movies
Pizza|Cheese
Hospital|Ward
Library|Books
Airport|Gate
Circus|Tent
Swimming pool|Splash
Treasure chest|Gold
Magnet|Pull
Compass|North
Alarm clock|Ring
Scissors|Cut
Camera|Click
Headphones|Music
Microwave|Heat
Blanket|Warm
Tent|Camping
Campfire|Marshmallow
Waterfall|Cascade
Cactus|Spines
Spider web|Silk
Rocket|Launch
Train station|Platform
Hot air balloon|Basket
Submarine|Deep
Crown|Royal
Diamond ring|Proposal
Football|Kick
Trophy|Winner
Mailbox|Letters
Fire hydrant|Red
Traffic light|Signal
Bridge|River
Skyscraper|Tall
Windmill|Holland
Tree house|Branches
Swing|Park
Slide|Park
Sandcastle|Beach
Kite|String
Trampoline|Bounce
Haunted house|Spooky
Snow globe|Shake
Hourglass|Sand
Map|Directions
Globe|Round
Microscope|Tiny
Stethoscope|Heartbeat
Thermometer|Fever
Wheelchair|Wheels
Parachute|Fall
Anchor|Ship
Sword|Blade
Shield|Protect
Bow and arrow|Target
Magic wand|Spell
Crystal ball|Future
Time machine|Past
Ghost|Sheet
Swimming|Water
Dancing|Music
Cooking|Kitchen
Sleeping|Night
Sneezing|Nose
Whistling|Lips
Juggling|Balls
Painting|Canvas
Knitting|Wool
Skating|Wheels
Surfing|Waves
Climbing|Rope
Laughing|Joke
Crying|Tears
Shouting|Loud
Whispering|Quiet
Running|Legs
Jumping|Air
Skipping|Rope
Boxing|Gloves
Fishing|Hook
Shopping|Mall
Typing|Keyboard
Texting|Phone
Singing|Voice
Reading|Book
Drawing|Pencil
Driving|Steering
Flying|Wings
Digging|Spade
Sweeping|Dust
Ironing|Clothes
Praying|Hands
Meditating|Calm
Yawning|Tired
Clapping|Hands
Hugging|Arms
Arguing|Fight
Celebrating|Party
Gardening|Plants
Baking|Oven
Sewing|Needle
Hiking|Trail
Camping|Tent
Diving|Deep
Bowling|Pins
Batting|Crease
Brushing teeth|Morning
Taking a selfie|Pose
Snoring|Noise
Winking|Eye
Shivering|Cold
Stretching|Muscles
Tiptoeing|Quiet
Crawling|Baby
Rowing|Oars
Paddling|Boat
Skiing|Slopes
Bungee jumping|Cord
Skydiving|Plane
Hula hooping|Hips
Moonwalking|Backwards
Breakdancing|Spin
Headbanging|Rock
Sleepwalking|Night
Daydreaming|Distracted
Gossiping|Rumours
Bargaining|Price
Proposing|Ring
Apologising|Sorry
Complaining|Grumpy
Showing off|Brag
Photobombing|Background
Binge-watching|Episodes
Scrolling|Feed
Unboxing|Parcel
Vlogging|Camera
Live streaming|Viewers
Online shopping|Cart
Tiger|Stripes
Elephant|Trunk
Peacock|Feathers
Cobra|Hood
Monkey|Banana
Camel|Hump
Cow|Milk
Lion|Mane
Giraffe|Neck
Penguin|Waddle
Kangaroo|Pouch
Panda|Bamboo
Dolphin|Clever
Shark|Fin
Octopus|Tentacles
Crocodile|Jaws
Owl|Night
Parrot|Talk
Butterfly|Wings
Honeybee|Hive
Horse|Gallop
Zebra|Stripes
Rhinoceros|Horn
Hippopotamus|River
Wolf|Howl
Fox|Sly
Bear|Hibernate
Rabbit|Ears
Squirrel|Nuts
Frog|Croak
Tortoise|Slow
Eagle|Sharp
Crow|Black
Pigeon|Pecking
Goat|Bleat
Buffalo|Horns
Deer|Antlers
Leopard|Spots
Gorilla|Chest
Polar bear|Arctic
Cheetah|Fast
Hyena|Laugh
Jackal|Howl
Mongoose|Snake
Sloth|Lazy
Koala|Eucalyptus
Chameleon|Colours
Flamingo|Pink
Swan|Lake
Duck|Quack
Hen|Eggs
Rooster|Dawn
Sheep|Wool
Pig|Mud
Donkey|Load
Mule|Stubborn
Yak|Mountains
Llama|Spit
Seal|Flippers
Walrus|Tusks
Whale|Huge
Jellyfish|Sting
Starfish|Arms
Crab|Sideways
Lobster|Claws
Snail|Shell
Ant|Colony
Mosquito|Bite
Cockroach|Kitchen
Spider|Web
Scorpion|Tail
Bat|Cave
Woodpecker|Tapping
Hummingbird|Hover
Ostrich|Sand
Vulture|Circling
Kingfisher|River
Myna|Chatter
Sparrow|Small
Lizard|Wall
Doctor|Clinic
Teacher|Class
Pilot|Cockpit
Chef|Kitchen
Police officer|Uniform
Firefighter|Hose
Farmer|Fields
Engineer|Build
Lawyer|Court
Dentist|Teeth
Nurse|Ward
Astronaut|Space
Scientist|Lab
Actor|Stage
Singer|Mic
Dancer|Steps
Photographer|Lens
Journalist|News
Barber|Haircut
Tailor|Stitch
Plumber|Pipes
Electrician|Wires
Carpenter|Wood
Mechanic|Garage
Taxi driver|Meter
Waiter|Tray
Shopkeeper|Counter
Banker|Loans
Postman|Letters
Security guard|Gate
Soldier|Army
Judge|Gavel
Architect|Blueprint
Painter|Brush
Magician|Trick
Clown|Nose
Detective|Clues
Fisherman|Net
Librarian|Shh
YouTuber|Subscribe
Cricketer|Pitch
Coach|Whistle
Vet|Pets
Zookeeper|Cages
Delivery rider|Parcel
Software engineer|Code
Priest|Temple
Tour guide|Tourists
Air hostess|Cabin
News anchor|Studio
Wedding planner|Decor
Chartered accountant|Taxes
Gym trainer|Reps
DJ|Decks
Comedian|Jokes
Spy|Secret
Pirate|Treasure
King|Throne
Google|Search
YouTube|Videos
Instagram|Reels
WhatsApp|Ticks
Facebook|Likes
Netflix|Binge
Amazon|Prime
Flipkart|Sale
Swiggy|Orange
Zomato|Red
Paytm|Wallet
Ola|Cab
Uber|Ride
Apple|Bitten
Samsung|Galaxy
Nike|Swoosh
Adidas|Stripes
Coca-Cola|Fizz
Pepsi|Blue
McDonald's|Arches
KFC|Colonel
Domino's|Delivery
Starbucks|Mermaid
Tata|Salt
Jio|Data
Airtel|Network
Amul|Dairy
Parle|Biscuits
Britannia|Bread
Cadbury|Purple
Maggi|Noodles
Lay's|Crisps
Disney|Castle
LEGO|Bricks
Tesla|Electric
Microsoft|Windows
Spotify|Playlist
PUBG|Chicken dinner
Minecraft|Blocks
Candy Crush|Sweets
Snapchat|Ghost
ChatGPT|Chatbot
IKEA|Flat-pack
Toyota|Reliable
Maruti Suzuki|Hatchback
Royal Enfield|Thump
Haldiram's|Namkeen
Dream11|Fantasy
Myntra|Fashion
Zepto|Minutes
Blinkit|Yellow
PhonePe|Purple
Google Pay|Scan
Rolex|Watch
Lamborghini|Bull
Ferrari|Horse
BMW|Kidney
Mercedes|Star
PlayStation|Console
Nintendo|Switch
Car|Wheels
Bus|Stop
Train|Tracks
Aeroplane|Wings
Ship|Deck
Bicycle|Pedals
Motorbike|Helmet
Scooter|Kick
Truck|Cargo
Tractor|Field
Ambulance|Siren
Fire engine|Ladder
Police car|Siren
Taxi|Meter
Metro|Underground
Skateboard|Tricks
Rowing boat|Oars
Canoe|Paddle
Cruise ship|Holiday
Bulldozer|Push
Army tank|Treads
Jet ski|Splash
Horse cart|Reins
Cycle rickshaw|Pedal
Limousine|Long
Monster truck|Huge
Tram|Wires
Cable car|Mountain
Snowmobile|Arctic
Spaceship|Stars
Roller coaster|Loop
Double-decker bus|Upstairs
Vande Bharat Express|Fast
School bus|Yellow
Garbage truck|Smell
Crane|Lift
Hovercraft|Cushion
Cricket|Wicket
Football|Goal
Hockey|Stick
Badminton|Shuttle
Tennis|Racquet
Chess|Checkmate
Wrestling|Mat
Boxing|Ring
Archery|Bow
Javelin throw|Spear
Table tennis|Paddle
Basketball|Hoop
Volleyball|Net
Golf|Hole
Formula 1|Pit stop
Swimming race|Lanes
Marathon|Long
Cycling|Pedal
Shooting|Target
Ludo|Dice
Snakes and ladders|Board
Kite fighting|Manjha
Gilli danda|Stick
Hide and seek|Count
Musical chairs|Party
Pittu|Stones
Rugby|Tackle
Baseball|Bat
Ice hockey|Puck
Skiing|Slopes
Surfing|Waves
Skateboarding|Ramp
Gymnastics|Flip
Weightlifting|Barbell
High jump|Bar
Long jump|Sand
Pole vault|Bar
Fencing|Sword
Karate|Belt
Judo|Throw
Taekwondo|Kick
Sumo wrestling|Ring
Horse racing|Jockey
Polo|Mallet
Snooker|Cue
Darts|Bullseye
Poker|Cards
Video games|Controller
Dodgeball|Gym
Tug of war|Rope
Lagori|Stones
Langdi|Hop
Chain cricket|Hands
Rock paper scissors|Hands
Treasure hunt|Clues
`;
  const H = {};
  for (const line of RAW.split("\n")) {
    const i = line.indexOf("|");
    if (i > 0) H[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  W.IMPOSTER_HINTS = H;
})(typeof window !== "undefined" ? window : globalThis);
if (typeof module !== "undefined") module.exports = globalThis.IMPOSTER_HINTS || (typeof window !== "undefined" && window.IMPOSTER_HINTS);
