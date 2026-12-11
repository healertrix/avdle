// Crorepati: more Fastest Finger First (part 13). Items are listed in the right order; the game
// shuffles them every round. Same shape as data/kbc.js: [question, items, order, solution].
(() => {
  const D = window.KBC_DATA;
  if (!D || !D.fff) return;
  const inOrder = (q, items, why) => [q, items, [0, 1, 2, 3], why];
  D.fff.push(
    inOrder("Arrange these Mughal emperors in the order they ruled, earliest first.", ["Babur", "Akbar", "Shah Jahan", "Aurangzeb"], "Babur (from 1526), Akbar (1556), Shah Jahan (1628), Aurangzeb (1658)."),
    inOrder("Arrange these Indian cricket World Cup wins in order, earliest first.", ["ODI World Cup under Kapil Dev", "T20 World Cup under MS Dhoni", "ODI World Cup under MS Dhoni", "T20 World Cup under Rohit Sharma"], "1983, 2007, 2011 and 2024."),
    inOrder("Arrange these planets from smallest to largest.", ["Mercury", "Mars", "Earth", "Jupiter"], "Mercury, Mars, Earth, Jupiter."),
    inOrder("Arrange these Indian states by when they were formed, earliest first.", ["Andhra State", "Gujarat", "Haryana", "Telangana"], "Andhra State (1953), Gujarat (1960), Haryana (1966), Telangana (2014)."),
    inOrder("Arrange these inventions in the order they appeared, earliest first.", ["Printing press with movable type (Gutenberg)", "Steam locomotive", "Telephone", "World Wide Web"], "Gutenberg's press (c. 1440), steam locomotive (1804), telephone (1876), World Wide Web (1989)."),
    inOrder("Arrange these Presidents of India in the order they took office.", ["Rajendra Prasad", "Zakir Husain", "APJ Abdul Kalam", "Droupadi Murmu"], "Rajendra Prasad (1950), Zakir Husain (1967), APJ Abdul Kalam (2002), Droupadi Murmu (2022)."),
    inOrder("Arrange these rivers from longest to shortest.", ["Nile", "Ganga", "Rhine", "Thames"], "Nile (about 6,650 km), Ganga (about 2,525 km), Rhine (about 1,230 km), Thames (about 346 km)."),
    inOrder("Arrange these Indian space missions in order of launch, earliest first.", ["Aryabhata", "Chandrayaan-1", "Mangalyaan", "Chandrayaan-3"], "Aryabhata (1975), Chandrayaan-1 (2008), Mangalyaan (2013), Chandrayaan-3 (2023)."),
    inOrder("Arrange these in the order of the colours of a rainbow, from the outside in.", ["Red", "Yellow", "Green", "Violet"], "A rainbow runs red, orange, yellow, green, blue, indigo, violet."),
    inOrder("Arrange these battles in the order they were fought, earliest first.", ["First Battle of Panipat", "Battle of Haldighati", "Battle of Plassey", "Third Battle of Panipat"], "Panipat I (1526), Haldighati (1576), Plassey (1757), Panipat III (1761)."),
    inOrder("Arrange these from the smallest to the largest unit of digital storage.", ["Kilobyte", "Megabyte", "Gigabyte", "Terabyte"], "Kilobyte, megabyte, gigabyte, terabyte: each about a thousand times the one before."),
    inOrder("Arrange these continents from largest to smallest by area.", ["Asia", "Africa", "Europe", "Australia"], "Asia, Africa, Europe, Australia (Oceania)."),
    inOrder("Arrange these Hindi films by release year, earliest first.", ["Mother India", "Sholay", "Dilwale Dulhania Le Jayenge", "Lagaan"], "Mother India (1957), Sholay (1975), DDLJ (1995), Lagaan (2001)."),
    inOrder("Arrange these stages of a butterfly's life in order.", ["Egg", "Caterpillar (larva)", "Pupa (chrysalis)", "Adult butterfly"], "Egg, larva, pupa, adult: complete metamorphosis."),
    inOrder("Arrange these Indian Prime Ministers in the order they first took office.", ["Jawaharlal Nehru", "Indira Gandhi", "PV Narasimha Rao", "Manmohan Singh"], "Nehru (1947), Indira Gandhi (1966), Narasimha Rao (1991), Manmohan Singh (2004)."),
    inOrder("Arrange these mountains from highest to lowest.", ["Mount Everest", "Kangchenjunga", "Nanda Devi", "Mount Kilimanjaro"], "Everest (8,849 m), Kangchenjunga (8,586 m), Nanda Devi (7,816 m), Kilimanjaro (5,895 m)."),
    inOrder("Arrange these Olympic medals and finishes from best to worst.", ["Gold", "Silver", "Bronze", "Fourth place"], "Gold, silver, bronze, and then fourth, with no medal."),
    inOrder("Arrange these elements by atomic number, lowest first.", ["Hydrogen", "Carbon", "Oxygen", "Iron"], "Hydrogen (1), carbon (6), oxygen (8), iron (26)."),
    inOrder("Arrange these world wonders by when they were built, oldest first.", ["Great Pyramid of Giza", "Colosseum", "Taj Mahal", "Eiffel Tower"], "Great Pyramid (c. 2560 BC), Colosseum (AD 80), Taj Mahal (completed c. 1653), Eiffel Tower (1889)."),
    inOrder("Arrange these Indian festivals in the order they usually fall in the year, from January.", ["Makar Sankranti", "Holi", "Raksha Bandhan", "Diwali"], "Makar Sankranti (January), Holi (March), Raksha Bandhan (August), Diwali (October or November)."),
    inOrder("Arrange these from the fastest to the slowest land animal.", ["Cheetah", "Horse", "Elephant", "Tortoise"], "Cheetah (about 110 km/h), horse (about 70 km/h), elephant (about 40 km/h), tortoise (well under 1 km/h)."),
    inOrder("Arrange these Grand Slam tennis tournaments in the order they are played in a year.", ["Australian Open", "French Open", "Wimbledon", "US Open"], "Australian Open (January), French Open (May–June), Wimbledon (June–July), US Open (August–September)."),
    inOrder("Arrange these historical periods in order, earliest first.", ["Indus Valley Civilisation", "Maurya Empire", "Gupta Empire", "Delhi Sultanate"], "Indus Valley (c. 3300–1300 BC), Maurya (from 322 BC), Gupta (from c. AD 320), Delhi Sultanate (from 1206)."),
    inOrder("Arrange these layers of the Earth from the surface inwards.", ["Crust", "Mantle", "Outer core", "Inner core"], "Crust, mantle, outer core (liquid), inner core (solid)."),
    inOrder("Arrange these FIFA World Cup hosts in order, earliest first.", ["Argentina", "Japan and South Korea", "South Africa", "Qatar"], "Argentina (1978), Japan and South Korea (2002), South Africa (2010), Qatar (2022)."),
    inOrder("Arrange these Indian coins and notes from the lowest to the highest value.", ["₹10 coin", "₹50 note", "₹200 note", "₹500 note"], "₹10, ₹50, ₹200, ₹500."),
    inOrder("Arrange these oceans from largest to smallest.", ["Pacific", "Atlantic", "Indian", "Arctic"], "Pacific, Atlantic, Indian, Arctic (the Southern Ocean sits between the Indian and the Arctic)."),
    inOrder("Arrange these Indian cities from north to south.", ["Srinagar", "Delhi", "Nagpur", "Chennai"], "Srinagar, Delhi, Nagpur, Chennai."),
    inOrder("Arrange these scientists by birth, earliest first.", ["Galileo Galilei", "Isaac Newton", "Albert Einstein", "Stephen Hawking"], "Galileo (1564), Newton (1643), Einstein (1879), Hawking (1942)."),
    inOrder("Arrange these from the largest to the smallest by population (2020s).", ["India", "United States", "Brazil", "Japan"], "India (over 1.4 billion), US (about 335 million), Brazil (about 215 million), Japan (about 124 million)."),
    inOrder("Arrange these phases of the Moon starting from the new moon.", ["New moon", "First quarter", "Full moon", "Last quarter"], "New moon, first quarter (waxing half), full moon, last quarter (waning half)."),
    inOrder("Arrange these Indian classical dance forms by their home state, from north to south.", ["Kathak (Uttar Pradesh)", "Odissi (Odisha)", "Kuchipudi (Andhra Pradesh)", "Kathakali (Kerala)"], "Uttar Pradesh, Odisha, Andhra Pradesh, Kerala: north to south."),
    inOrder("Arrange these Harry Potter books in the order they were published.", ["The Philosopher's Stone", "The Prisoner of Azkaban", "The Half-Blood Prince", "The Deathly Hallows"], "Books 1 (1997), 3 (1999), 6 (2005) and 7 (2007)."),
    inOrder("Arrange these numbers from smallest to largest.", ["Square root of 64", "2 to the power of 4", "5 squared", "3 cubed"], "√64 = 8, 2⁴ = 16, 5² = 25, 3³ = 27."),
    inOrder("Arrange these social media services by launch year, earliest first.", ["Facebook", "YouTube", "Twitter", "Instagram"], "Facebook (2004), YouTube (2005), Twitter (2006), Instagram (2010)."),
    inOrder("Arrange these Indian gold-medal moments at the Olympics in order, earliest first.", ["Men's hockey at Amsterdam", "Men's hockey at Moscow", "Abhinav Bindra, shooting", "Neeraj Chopra, javelin"], "Hockey at Amsterdam (1928), hockey at Moscow (1980), Abhinav Bindra at Beijing (2008), Neeraj Chopra at Tokyo (2021)."),
  );
})();
