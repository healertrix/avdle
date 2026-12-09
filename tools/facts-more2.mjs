// Even more hand-curated trivia sets for the map. Same rules as facts-source.mjs and facts-more.mjs:
// complete answer lists, stable facts (or a stated date), a short detail for every answer.
// Open-ended topics name their items in the prompt, so every item is answerable.

export const MORE2 = [
  // ================= sport =================
  {
    id: "f1-2025", family: "sport", topic: "2025 Formula One World Championship", source: "Wikipedia: 2025 Formula One World Championship",
    text: "Pin a country that hosted a Formula One Grand Prix in 2025.", why: "",
    answers: {
      AUS: "Australia opened the 2025 season in Melbourne's Albert Park", CHN: "China raced at the Shanghai International Circuit",
      JPN: "Japan's Grand Prix is at Suzuka", BHR: "Bahrain races at night at Sakhir", SAU: "Saudi Arabia raced on the Jeddah street circuit",
      USA: "The United States had three races: Miami, Austin and Las Vegas", ITA: "Italy had two: Imola and Monza",
      MCO: "Monaco's street race is the most famous of all", ESP: "Spain raced at Barcelona-Catalunya", CAN: "Canada races in Montreal",
      AUT: "Austria races at the Red Bull Ring", GBR: "Britain's Grand Prix is at Silverstone", BEL: "Belgium races at Spa-Francorchamps",
      HUN: "Hungary races at the Hungaroring near Budapest", NLD: "The Netherlands raced at Zandvoort", AZE: "Azerbaijan races through the streets of Baku",
      SGP: "Singapore hosts F1's first night race, at Marina Bay", MEX: "Mexico races in Mexico City", BRA: "Brazil races at Interlagos in São Paulo",
      QAT: "Qatar raced at Lusail", ARE: "Abu Dhabi in the UAE hosted the 2025 finale at Yas Marina",
    },
  },
  {
    id: "f1-champions", family: "sport", topic: "List of Formula One World Drivers' Champions", source: "Wikipedia: List of Formula One World Drivers' Champions",
    text: "Pin the home country of one of these Formula One world champions: Fangio, Senna, Schumacher, Hamilton, Verstappen, Alonso, Lauda, Prost, Häkkinen or Jacques Villeneuve.", why: "",
    answers: {
      ARG: "Juan Manuel Fangio of Argentina won five titles in the 1950s", BRA: "Ayrton Senna of Brazil won three titles",
      DEU: "Michael Schumacher of Germany won seven titles", GBR: "Lewis Hamilton of Britain won seven titles",
      NLD: "Max Verstappen of the Netherlands won four in a row from 2021", ESP: "Fernando Alonso of Spain won in 2005 and 2006",
      AUT: "Niki Lauda of Austria won three titles", FRA: "Alain Prost of France won four titles",
      FIN: "Mika Häkkinen of Finland won in 1998 and 1999", CAN: "Jacques Villeneuve of Canada won in 1997",
    },
  },
  {
    id: "ballon-dor", family: "sport", topic: "Ballon d'Or", source: "Wikipedia: Ballon d'Or",
    text: "Pin the home country of one of these Ballon d'Or winners: Messi, Cristiano Ronaldo, Modrić, Kaká, George Weah, Rodri, Cruyff, Shevchenko, Nedvěd, Stoichkov or Lev Yashin.", why: "",
    answers: {
      ARG: "Lionel Messi of Argentina has won it eight times", PRT: "Cristiano Ronaldo of Portugal has won it five times",
      HRV: "Luka Modrić of Croatia won in 2018", BRA: "Kaká of Brazil won in 2007", LBR: "George Weah of Liberia won in 1995, the only African winner",
      ESP: "Rodri of Spain won in 2024", NLD: "Johan Cruyff of the Netherlands won three times", UKR: "Andriy Shevchenko of Ukraine won in 2004",
      CZE: "Pavel Nedvěd of Czechia won in 2003", BGR: "Hristo Stoichkov of Bulgaria won in 1994", RUS: "Lev Yashin, born in Moscow, won in 1963, the only goalkeeper to win",
    },
  },
  {
    id: "hockey-world-cup", family: "sport", topic: "Men's FIH Hockey World Cup", source: "Wikipedia: Men's FIH Hockey World Cup",
    text: "Pin a country that has won the men's field hockey World Cup.", why: "",
    answers: {
      PAK: "Pakistan have won it four times, the most", NLD: "The Netherlands have won it three times", AUS: "Australia have won it three times",
      DEU: "Germany have won it three times, most recently in 2023", IND: "India won in 1975 in Kuala Lumpur", BEL: "Belgium won in 2018 in Bhubaneswar",
    },
  },
  {
    id: "asian-games-hosts", family: "sport", topic: "Asian Games", source: "Wikipedia: Asian Games",
    text: "Pin a country that has hosted the Asian Games.", why: "",
    answers: {
      IND: "India hosted the first Asian Games in New Delhi in 1951, and again in 1982", PHL: "The Philippines hosted in Manila in 1954",
      JPN: "Japan hosted in Tokyo in 1958 and Hiroshima in 1994", IDN: "Indonesia hosted in Jakarta in 1962 and Jakarta-Palembang in 2018",
      THA: "Thailand has hosted four times in Bangkok", IRN: "Iran hosted in Tehran in 1974", KOR: "South Korea hosted in Seoul, Busan and Incheon",
      CHN: "China hosted in Beijing, Guangzhou and Hangzhou", QAT: "Qatar hosted in Doha in 2006",
    },
  },
  {
    id: "commonwealth-games-hosts", family: "sport", topic: "Commonwealth Games", source: "Wikipedia: Commonwealth Games",
    text: "Pin a country that has hosted the Commonwealth Games.", why: "",
    answers: {
      CAN: "Canada hosted the first Games, in Hamilton in 1930", GBR: "The UK has hosted many times, in England, Scotland and Wales",
      AUS: "Australia has hosted five times, most recently the Gold Coast in 2018", NZL: "New Zealand has hosted three times",
      JAM: "Jamaica hosted in Kingston in 1966", MYS: "Malaysia hosted in Kuala Lumpur in 1998", IND: "India hosted in Delhi in 2010",
    },
  },

  // ================= politics =================
  {
    id: "commonwealth-realms", family: "politics", topic: "Commonwealth realm", source: "Wikipedia: Commonwealth realm",
    text: "Pin a country where King Charles III is head of state.", why: "King Charles III is head of state of 15 Commonwealth realms, among them",
    answers: {
      GBR: "The United Kingdom", CAN: "Canada", AUS: "Australia", NZL: "New Zealand", JAM: "Jamaica", BHS: "The Bahamas", BLZ: "Belize",
      ATG: "Antigua and Barbuda", GRD: "Grenada", KNA: "Saint Kitts and Nevis", LCA: "Saint Lucia", VCT: "Saint Vincent and the Grenadines",
      PNG: "Papua New Guinea", SLB: "Solomon Islands", TUV: "Tuvalu",
    },
  },
  {
    id: "schengen", family: "politics", topic: "Schengen Area", source: "Wikipedia: Schengen Area",
    text: "Pin a country in the Schengen Area of passport-free travel (as of 2025).", why: "The 29 countries of the Schengen Area include",
    answers: {
      AUT: "Austria", BEL: "Belgium", BGR: "Bulgaria, which joined fully in 2025", HRV: "Croatia, since 2023", CZE: "Czechia", DNK: "Denmark",
      EST: "Estonia", FIN: "Finland", FRA: "France", DEU: "Germany", GRC: "Greece", HUN: "Hungary", ISL: "Iceland, outside the EU", ITA: "Italy",
      LVA: "Latvia", LIE: "Liechtenstein, outside the EU", LTU: "Lithuania", LUX: "Luxembourg, where the agreement was signed", MLT: "Malta",
      NLD: "The Netherlands", NOR: "Norway, outside the EU", POL: "Poland", PRT: "Portugal", ROU: "Romania, which joined fully in 2025",
      SVK: "Slovakia", SVN: "Slovenia", ESP: "Spain", SWE: "Sweden", CHE: "Switzerland, outside the EU",
    },
  },
  {
    id: "gcc", family: "politics", topic: "Gulf Cooperation Council", source: "Wikipedia: Gulf Cooperation Council",
    text: "Pin a member of the Gulf Cooperation Council.", why: "The Gulf Cooperation Council has six members, and one of them is",
    answers: { SAU: "Saudi Arabia, where the GCC is based (Riyadh)", ARE: "The United Arab Emirates", QAT: "Qatar", KWT: "Kuwait", BHR: "Bahrain", OMN: "Oman" },
  },
  {
    id: "asia-monarchies", family: "politics", topic: "List of current monarchies", source: "Wikipedia: List of current monarchies",
    text: "Pin a country in Asia that has a reigning monarch.", why: "",
    answers: {
      JPN: "Japan has an emperor, the world's oldest hereditary monarchy", THA: "Thailand has a king", BTN: "Bhutan has a king, the Druk Gyalpo",
      BRN: "Brunei has a sultan", KHM: "Cambodia has a king", MYS: "Malaysia has a king elected from nine state rulers every five years",
      JOR: "Jordan has a king", SAU: "Saudi Arabia has a king", ARE: "The UAE's federation is made up of seven monarchies",
      QAT: "Qatar has an emir", KWT: "Kuwait has an emir", BHR: "Bahrain has a king", OMN: "Oman has a sultan",
    },
  },
  {
    id: "brics", family: "politics", topic: "BRICS", source: "Wikipedia: BRICS",
    text: "Pin a full member of BRICS (as of 2025).", why: "",
    answers: {
      BRA: "Brazil, a founder", RUS: "Russia, a founder", IND: "India, a founder", CHN: "China, a founder", ZAF: "South Africa, which joined in 2010",
      EGY: "Egypt, which joined in 2024", ETH: "Ethiopia, which joined in 2024", IRN: "Iran, which joined in 2024", ARE: "The UAE, which joined in 2024",
      IDN: "Indonesia, which joined in 2025",
    },
  },
  {
    id: "new-capitals", family: "history", topic: "Planned capital", source: "Wikipedia: Planned capital",
    text: "Pin a country whose capital was built as a new planned city: Brasília, Canberra, Abuja, Islamabad, New Delhi, Naypyidaw, Belmopan, Dodoma or Yamoussoukro.", why: "",
    answers: {
      BRA: "Brasília replaced Rio de Janeiro in 1960", AUS: "Canberra was chosen as a compromise between Sydney and Melbourne",
      NGA: "Abuja replaced Lagos in 1991", PAK: "Islamabad replaced Karachi in the 1960s", IND: "New Delhi was built by the British and inaugurated in 1931",
      MMR: "Naypyidaw replaced Yangon in 2005-06", BLZ: "Belmopan replaced Belize City after a hurricane in 1961",
      TZA: "Dodoma became the official capital instead of Dar es Salaam", CIV: "Yamoussoukro, the president's home village, became the capital in 1983",
    },
  },
  {
    id: "old-names", family: "history", topic: "Geographical renaming", source: "Wikipedia: List of former country names",
    text: "Pin a country that used to be called one of these: Ceylon, Burma, Persia, Siam, Upper Volta, Dahomey, Zaire, Rhodesia, Swaziland, Gold Coast, British Honduras, Bechuanaland or Nyasaland.", why: "",
    answers: {
      LKA: "Sri Lanka was Ceylon until 1972", MMR: "Myanmar was officially Burma until 1989", IRN: "Iran was known abroad as Persia until 1935",
      THA: "Thailand was Siam until 1939", BFA: "Burkina Faso was Upper Volta until 1984", BEN: "Benin was Dahomey until 1975",
      COD: "The Democratic Republic of the Congo was Zaire from 1971 to 1997", ZWE: "Zimbabwe was Rhodesia until 1980",
      SWZ: "Eswatini was Swaziland until 2018", GHA: "Ghana was the Gold Coast until 1957", BLZ: "Belize was British Honduras until 1973",
      BWA: "Botswana was Bechuanaland until 1966", MWI: "Malawi was Nyasaland until 1964",
    },
  },
  {
    id: "mughal-lands", family: "history", topic: "Mughal Empire", source: "Wikipedia: Mughal Empire",
    text: "Pin a country with land that was part of the Mughal Empire at its height.", why: "",
    answers: {
      IND: "India, the empire's heartland, with capitals at Agra, Fatehpur Sikri and Delhi", PAK: "Pakistan, including Lahore, a Mughal capital",
      BGD: "Bangladesh, the rich province of Bengal", AFG: "Afghanistan, including Kabul, where Babur is buried",
    },
  },

  // ================= culture and food =================
  {
    id: "eurovision-winners", family: "culture", topic: "List of Eurovision Song Contest winners", source: "Wikipedia: List of Eurovision Song Contest winners",
    text: "Pin a country that won the Eurovision Song Contest between 1956 and 2025.", why: "",
    answers: {
      CHE: "Switzerland won the first contest in 1956, and in 1988 and 2024", NLD: "The Netherlands have won five times", FRA: "France have won five times",
      LUX: "Luxembourg have won five times", GBR: "The UK have won five times", ESP: "Spain won in 1968 and 1969", MCO: "Monaco won in 1971",
      ISR: "Israel have won four times", IRL: "Ireland have won seven times, including three in a row", SWE: "Sweden have won seven times, ABBA in 1974 among them",
      NOR: "Norway have won three times", BEL: "Belgium won in 1986", DEU: "Germany won in 1982 and 2010", ITA: "Italy won in 1964, 1990 and 2021",
      DNK: "Denmark have won three times", EST: "Estonia won in 2001", LVA: "Latvia won in 2002", TUR: "Turkey won in 2003", UKR: "Ukraine have won three times",
      GRC: "Greece won in 2005", FIN: "Finland won in 2006 with Lordi", SRB: "Serbia won in 2007", RUS: "Russia won in 2008", AZE: "Azerbaijan won in 2011",
      AUT: "Austria won in 1966, 2014 and 2025", PRT: "Portugal won in 2017",
    },
  },
  {
    id: "film-industries", family: "culture", topic: "Film industries", source: "Wikipedia: film industry nicknames",
    text: "Pin the home of one of these film industries: Hollywood, Bollywood, Nollywood, Lollywood, Dhallywood or Ghallywood.", why: "",
    answers: {
      USA: "Hollywood, in Los Angeles", IND: "Bollywood, the Hindi film industry in Mumbai (Tollywood and Kollywood are Indian too)",
      NGA: "Nollywood in Nigeria makes more films a year than Hollywood", PAK: "Lollywood is Pakistan's film industry, from Lahore",
      BGD: "Dhallywood is Bangladesh's film industry in Dhaka", GHA: "Ghallywood is Ghana's film industry",
    },
  },
  {
    id: "dances", family: "culture", topic: "Folk dance", source: "Wikipedia: each dance",
    text: "Pin the birthplace of one of these dances: tango, samba, flamenco, haka, polka, merengue, kathakali, sirtaki or kizomba.", why: "",
    answers: {
      ARG: "Tango was born in the dance halls of Buenos Aires", URY: "Tango also grew up across the river in Montevideo",
      BRA: "Samba comes from Bahia and Rio de Janeiro", ESP: "Flamenco comes from Andalusia", NZL: "The haka is a Māori ceremonial dance",
      CZE: "Polka began in Bohemia in the 1830s", DOM: "Merengue is the national dance of the Dominican Republic",
      IND: "Kathakali is a dance-drama from Kerala", GRC: "Sirtaki was created for the 1964 film 'Zorba the Greek'", AGO: "Kizomba comes from Angola",
    },
  },
  {
    id: "instruments", family: "culture", topic: "Musical instruments by origin", source: "Wikipedia: each instrument",
    text: "Pin the home of one of these instruments: sitar, didgeridoo, balalaika, koto, steelpan, mbira, alphorn, bouzouki, kantele, guzheng or gayageum.", why: "",
    answers: {
      IND: "The sitar, played by Ravi Shankar, is from India", AUS: "The didgeridoo is an Aboriginal Australian instrument",
      RUS: "The triangular balalaika is from Russia", JPN: "The koto is Japan's 13-string zither", TTO: "The steelpan was invented in Trinidad and Tobago",
      ZWE: "The mbira, a thumb piano, is the Shona people's instrument in Zimbabwe", CHE: "The alphorn echoes across the Swiss Alps",
      GRC: "The bouzouki is the sound of Greek rebetiko music", FIN: "The kantele is Finland's national instrument",
      CHN: "The guzheng is a Chinese plucked zither", KOR: "The gayageum is a Korean zither",
    },
  },
  {
    id: "breads", family: "food", topic: "List of breads", source: "Wikipedia: List of breads",
    text: "Pin the home of one of these breads: baguette, injera, arepa, focaccia, pretzel, lavash, pandesal, naan, tortilla or soda bread.", why: "",
    answers: {
      FRA: "The baguette is France's long thin loaf", ETH: "Injera, the spongy teff flatbread, is Ethiopian", ERI: "Injera is eaten in Eritrea too",
      VEN: "The corn arepa is a Venezuelan staple", COL: "Arepas are just as loved in Colombia", ITA: "Focaccia comes from Liguria in Italy",
      DEU: "The knotted pretzel (Brezel) is from southern Germany", ARM: "Lavash is on UNESCO's list as Armenian heritage",
      PHL: "Pandesal is the Philippines' breakfast roll", IND: "Naan is baked in a tandoor in north India",
      MEX: "The tortilla is the Mexican flatbread of corn", IRL: "Soda bread is Ireland's, raised with bicarbonate of soda",
    },
  },
  {
    id: "sweets", family: "food", topic: "List of desserts", source: "Wikipedia: each dessert",
    text: "Pin the home of one of these sweets: tiramisu, pastel de nata, brigadeiro, Sachertorte, pavlova, mochi, gulab jamun, baklava, churros, macarons or alfajores.", why: "",
    answers: {
      ITA: "Tiramisu comes from the Veneto in Italy", PRT: "Pastel de nata was first made by monks in Belém, Lisbon",
      BRA: "Brigadeiros are Brazil's chocolate truffles", AUT: "The Sachertorte was created in Vienna",
      AUS: "Australia claims the pavlova, named after the ballerina Anna Pavlova", NZL: "New Zealand claims the pavlova too",
      JPN: "Mochi are Japanese rice cakes", IND: "Gulab jamun are fried milk balls in syrup from India",
      TUR: "Baklava was perfected in the Ottoman palace kitchens of Istanbul", ESP: "Churros are Spain's fried dough, dipped in chocolate",
      FRA: "Macarons are the French almond meringue cookies", ARG: "Alfajores filled with dulce de leche are an Argentine favourite",
    },
  },
  {
    id: "car-brands", family: "origins", topic: "List of car brands", source: "Wikipedia: List of car brands",
    text: "Pin the home of one of these car makers: Toyota, Volkswagen, Ferrari, Renault, Volvo, Hyundai, Tata, Škoda, SEAT, Ford, Geely, Proton, Dacia or Lada.", why: "",
    answers: {
      JPN: "Toyota is from Japan", DEU: "Volkswagen is from Wolfsburg, Germany", ITA: "Ferrari is from Maranello, Italy", FRA: "Renault is from France",
      SWE: "Volvo was founded in Gothenburg, Sweden", KOR: "Hyundai is from South Korea", IND: "Tata Motors is from India",
      CZE: "Škoda is from Mladá Boleslav, Czechia", ESP: "SEAT is from Barcelona, Spain", USA: "Ford is from Detroit, USA",
      CHN: "Geely, which owns Volvo, is from China", MYS: "Proton is Malaysia's national car maker", ROU: "Dacia is from Romania",
      RUS: "Lada is made in Tolyatti, Russia",
    },
  },
  {
    id: "tech-companies", family: "origins", topic: "Technology companies", source: "Wikipedia: each company",
    text: "Pin the home of one of these tech companies: Samsung, Sony, Nokia, Ericsson, Huawei, Infosys, SAP, ASML, TSMC, Shopify or Apple.", why: "",
    answers: {
      KOR: "Samsung is from Suwon, South Korea", JPN: "Sony is from Tokyo", FIN: "Nokia is from Espoo, Finland", SWE: "Ericsson is from Stockholm",
      CHN: "Huawei is from Shenzhen, China", IND: "Infosys is from Bengaluru, India", DEU: "SAP is from Walldorf, Germany",
      NLD: "ASML, which makes the machines that make chips, is from Veldhoven", TWN: "TSMC, the world's biggest chip maker, is from Hsinchu, Taiwan",
      CAN: "Shopify is from Ottawa, Canada", USA: "Apple is from Cupertino, California",
    },
  },
  {
    id: "chess-champions", family: "culture", topic: "World Chess Championship", source: "Wikipedia: World Chess Championship",
    text: "Pin the home country of one of these world chess champions: Capablanca, Euwe, Tal, Petrosian, Fischer, Anand, Carlsen, Ding Liren or Gukesh.", why: "",
    answers: {
      CUB: "José Raúl Capablanca of Cuba was champion from 1921", NLD: "Max Euwe of the Netherlands beat Alekhine in 1935",
      LVA: "Mikhail Tal, 'the Magician from Riga', was from Latvia", ARM: "Tigran Petrosian was Armenian",
      USA: "Bobby Fischer of the USA beat Spassky in Reykjavík in 1972", IND: "Viswanathan Anand and D Gukesh are both from Chennai, India",
      NOR: "Magnus Carlsen of Norway was champion from 2013 to 2023", CHN: "Ding Liren of China won in 2023",
    },
  },

  // ================= nature and geography =================
  {
    id: "big-islands", family: "nature", topic: "List of islands by area", source: "Wikipedia: List of islands by area",
    text: "Pin a country with land on one of the world's ten largest islands.", why: "",
    answers: {
      DNK: "Greenland, the largest island, is part of the Kingdom of Denmark", PNG: "Papua New Guinea shares New Guinea, the second largest",
      IDN: "Indonesia has parts of New Guinea and Borneo, and all of Sumatra", MYS: "Malaysia has Sabah and Sarawak on Borneo",
      BRN: "Brunei is on Borneo", MDG: "Madagascar is the fourth largest island", CAN: "Canada has Baffin, Victoria and Ellesmere islands",
      JPN: "Japan's Honshu is the seventh largest island", GBR: "Great Britain is the ninth largest island",
    },
  },
  {
    id: "straits", family: "sea", topic: "Strait", source: "Wikipedia: each strait",
    text: "Pin a country on the shore of one of these straits: Gibraltar, Hormuz, Bab-el-Mandeb, Malacca, Dover, Bering or Palk.", why: "",
    answers: {
      ESP: "Spain, on the Strait of Gibraltar", MAR: "Morocco, on the Strait of Gibraltar", IRN: "Iran, on the Strait of Hormuz",
      OMN: "Oman, whose Musandam peninsula juts into the Strait of Hormuz", YEM: "Yemen, on the Bab-el-Mandeb", DJI: "Djibouti, on the Bab-el-Mandeb",
      ERI: "Eritrea, near the Bab-el-Mandeb", MYS: "Malaysia, on the Strait of Malacca", IDN: "Indonesia (Sumatra), on the Strait of Malacca",
      GBR: "The UK, on the Strait of Dover (and Gibraltar is British)", FRA: "France, on the Strait of Dover", RUS: "Russia, on the Bering Strait",
      USA: "The United States (Alaska), on the Bering Strait", IND: "India, on the Palk Strait", LKA: "Sri Lanka, on the Palk Strait",
    },
  },
  {
    id: "high-capitals", family: "mountains", topic: "List of capital cities by elevation", source: "Wikipedia: List of capital cities by elevation",
    text: "Pin a country whose capital is more than 2,000 m above sea level.", why: "",
    answers: {
      BOL: "La Paz, the seat of government of Bolivia, is about 3,640 m up (and Sucre, the constitutional capital, about 2,800 m)",
      ECU: "Quito, Ecuador, is about 2,850 m up", COL: "Bogotá, Colombia, is about 2,640 m up", ETH: "Addis Ababa, Ethiopia, is about 2,355 m up",
      ERI: "Asmara, Eritrea, is about 2,325 m up", BTN: "Thimphu, Bhutan, is about 2,330 m up", YEM: "Sana'a, Yemen, is about 2,250 m up",
      MEX: "Mexico City is about 2,240 m up",
    },
  },
  {
    id: "danube-capitals", family: "river", topic: "Danube", source: "Wikipedia: Danube",
    text: "Pin a country whose capital city stands on the Danube.", why: "",
    answers: { AUT: "Vienna, Austria", SVK: "Bratislava, Slovakia", HUN: "Budapest, Hungary", SRB: "Belgrade, Serbia, where the Sava joins the Danube" },
  },
  {
    id: "enclaved", family: "nature", topic: "Enclave and exclave", source: "Wikipedia: Enclave and exclave",
    text: "Pin a country completely surrounded by just one other country.", why: "",
    answers: { LSO: "Lesotho is surrounded by South Africa", SMR: "San Marino is surrounded by Italy", VAT: "Vatican City is surrounded by Italy (Rome)" },
  },
];
