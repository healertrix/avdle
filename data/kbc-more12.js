// Crorepati: more questions (part 12) - the top rungs (₹1 Crore and ₹7 Crore) and more
// Fastest Finger First. Deep cuts from science, history, literature, art and sport. Same shape as data/kbc.js.
(() => {
  const D = window.KBC_DATA;
  if (!D || !D.tiers) return;
  const add = (tier, list) => D.tiers[tier].push(...list);

  // ₹1 Crore
  add(4, [
    ["Which Indian mathematician's work on 'mock theta functions' was described in his last letter to GH Hardy?", ["Srinivasa Ramanujan", "PC Mahalanobis", "DR Kaprekar", "Harish-Chandra"], 0, "Ramanujan wrote to Hardy about mock theta functions in January 1920, months before he died. Their meaning was only understood decades later."],
    ["The 'Sangam' literature of ancient Tamil Nadu is traditionally said to have been composed under which dynasty's patronage?", ["Pandyas", "Cholas", "Pallavas", "Cheras"], 0, "Legend says the three Sangams (academies) met at Madurai under the Pandya kings."],
    ["Who was the first Indian to be elected to the British House of Commons?", ["Dadabhai Naoroji", "Mancherjee Bhownaggree", "Shapurji Saklatvala", "Romesh Chunder Dutt"], 0, "Naoroji won Finsbury Central for the Liberals in 1892. Bhownaggree (1895) and Saklatvala (1922) followed."],
    ["Which element was discovered by Marie and Pierre Curie and named after Marie's homeland?", ["Polonium", "Radium", "Curium", "Francium"], 0, "They announced polonium in July 1898, named after Poland, months before radium."],
    ["Which Chola king sent a naval expedition to the Srivijaya empire in Southeast Asia?", ["Rajendra Chola I", "Rajaraja Chola I", "Kulottunga I", "Parantaka I"], 0, "Rajendra I's fleet raided Srivijaya around 1025, reaching Kadaram (Kedah) in Malaysia."],
    ["Who wrote 'Anandamath', the novel that contains 'Vande Mataram'?", ["Bankim Chandra Chattopadhyay", "Sarat Chandra Chattopadhyay", "Rabindranath Tagore", "Ishwar Chandra Vidyasagar"], 0, "Anandamath (1882) is set during the Sannyasi rebellion. 'Vande Mataram' was later adopted as the national song."],
    ["What is the name of the protein that carries oxygen in muscle cells (not blood)?", ["Myoglobin", "Haemoglobin", "Myosin", "Actin"], 0, "Myoglobin stores oxygen in muscles; it's why whale and seal meat is so dark. Myosin and actin make muscles contract."],
    ["The 'Ilbert Bill' controversy of 1883 was about what?", ["Allowing Indian judges to try European subjects", "Press censorship", "Salt tax", "Partition of Bengal"], 0, "Lord Ripon's bill let Indian judges try Europeans in criminal cases. The furious European backlash watered it down and helped spur Indian nationalism."],
    ["Which country was the first to grant women the right to stand for parliament as well as vote, in 1906?", ["Finland (Grand Duchy)", "New Zealand", "Norway", "Australia"], 0, "Finland, then a Grand Duchy of Russia, gave both rights in 1906, and 19 women were elected in 1907. New Zealand let women vote in 1893 but not stand until 1919."],
    ["Which composer wrote the 'Brandenburg Concertos'?", ["Johann Sebastian Bach", "George Frideric Handel", "Antonio Vivaldi", "Joseph Haydn"], 0, "Bach presented the six concertos to the Margrave of Brandenburg in 1721."],
    ["What is the name of the treaty that ended the First Anglo-Sikh War in 1846?", ["Treaty of Lahore", "Treaty of Amritsar", "Treaty of Bhairowal", "Treaty of Salbai"], 0, "The Treaty of Lahore (March 1846) took the Jalandhar Doab. The Treaty of Amritsar sold Kashmir to Gulab Singh a week later."],
    ["Which Indian physicist's name is used for the particle class 'bosons'?", ["Satyendra Nath Bose", "Jagadish Chandra Bose", "CV Raman", "Meghnad Saha"], 0, "Paul Dirac named bosons after SN Bose, whose 1924 paper Einstein translated and extended."],
    ["Which city was the capital of the Satavahana dynasty for much of its rule?", ["Pratishthana (Paithan)", "Pataliputra", "Ujjain", "Kanchipuram"], 0, "Pratishthana on the Godavari, today's Paithan in Maharashtra, was their chief capital; Amaravati became important later."],
    ["In which year did the Suez Canal open?", ["1869", "1882", "1914", "1856"], 0, "The canal opened on 17 November 1869. The Panama Canal opened in 1914."],
    ["Who was the first Asian to win a Nobel Prize in a science field?", ["CV Raman", "Hideki Yukawa", "Tsung-Dao Lee", "Har Gobind Khorana"], 0, "Raman won Physics in 1930. Yukawa was the first Japanese laureate, in 1949."],
    ["Which Mughal emperor's memoir is the 'Tuzuk-i-Jahangiri'?", ["Jahangir", "Babur", "Humayun", "Shah Jahan"], 0, "Jahangir wrote his own memoir. Babur's is the 'Baburnama', and Humayun's life was written by his sister Gulbadan Begum in the 'Humayun-nama'."],
    ["Which treaty created the European Union in 1992?", ["Maastricht Treaty", "Treaty of Rome", "Lisbon Treaty", "Schengen Agreement"], 0, "The Maastricht Treaty, signed in February 1992, created the EU and paved the way for the euro. The Treaty of Rome (1957) set up the EEC."],
    ["Who designed the city of Chandigarh?", ["Le Corbusier", "Edwin Lutyens", "Laurie Baker", "Charles Correa"], 0, "Le Corbusier led the plan from 1951, with Pierre Jeanneret, Maxwell Fry and Jane Drew. Lutyens designed New Delhi."],
    ["Which tennis player won the 'Golden Slam' (all four majors and Olympic gold in one year) in 1988?", ["Steffi Graf", "Martina Navratilova", "Chris Evert", "Monica Seles"], 0, "Graf won the Australian, French, Wimbledon and US Opens and gold in Seoul in 1988."],
    ["Which language was the 'Rigveda' composed in?", ["Vedic Sanskrit", "Prakrit", "Pali", "Classical Sanskrit"], 0, "The Rigveda, from about 1500-1200 BCE, uses an archaic form called Vedic Sanskrit. Classical Sanskrit was codified by Panini later."],
    ["Who was the first Indian-born woman to go to space?", ["Kalpana Chawla", "Sunita Williams", "Sirisha Bandla", "Shubhanshu Shukla"], 0, "Kalpana Chawla flew on STS-87 in 1997 and died in the Columbia disaster in 2003. Sunita Williams was born in Ohio."],
  ]);

  // ₹7 Crore
  add(5, [
    ["Which ruler issued the 'Gold Dinar' coins showing himself playing the veena?", ["Samudragupta", "Chandragupta II", "Kumaragupta I", "Harsha"], 0, "Samudragupta's 'lyrist type' gold coins show him seated playing a veena, matching the Allahabad Pillar's praise of his music."],
    ["Who was the British Prime Minister when India became independent?", ["Clement Attlee", "Winston Churchill", "Harold Macmillan", "Anthony Eden"], 0, "Attlee's Labour government passed the Indian Independence Act in July 1947."],
    ["Who was the first Indian to win a medal at the World Athletics Championships?", ["Anju Bobby George", "Neeraj Chopra", "Milkha Singh", "PT Usha"], 0, "Anju Bobby George won long jump bronze at Paris in 2003. Neeraj Chopra won India's first gold there in 2023."],
    ["Which Greek mathematician calculated the Earth's circumference using shadows at Syene and Alexandria?", ["Eratosthenes", "Archimedes", "Pythagoras", "Ptolemy"], 0, "Around 240 BCE Eratosthenes measured the angle of the noon shadow at Alexandria when the Sun was overhead at Syene, and got close to the real figure."],
    ["The 'Kuka movement' of the 19th century took place in which region?", ["Punjab", "Bengal", "Maharashtra", "Assam"], 0, "The Namdhari (Kuka) Sikhs led by Satguru Ram Singh opposed British rule and cow slaughter; 66 were blown from cannons at Malerkotla in 1872."],
    ["Which scientist first isolated the element fluorine, in 1886?", ["Henri Moissan", "Humphry Davy", "Antoine Lavoisier", "Carl Scheele"], 0, "Moissan isolated fluorine by electrolysis and won the 1906 Nobel Prize in Chemistry. Several earlier chemists were poisoned trying."],
    ["Which Delhi Sultan moved his capital from Delhi to Daulatabad?", ["Muhammad bin Tughluq", "Alauddin Khalji", "Firoz Shah Tughluq", "Iltutmish"], 0, "In 1327 he moved the capital to Devagiri, renamed Daulatabad, then moved it back a few years later."],
    ["Which Indian classical vocalist was the first musician to receive the Bharat Ratna?", ["MS Subbulakshmi", "Lata Mangeshkar", "Bhimsen Joshi", "Ravi Shankar"], 0, "MS Subbulakshmi received it in 1998. Ravi Shankar followed in 1999, then Lata Mangeshkar and Bismillah Khan."],
    ["Job Charnock set up the East India Company's settlement in 1690 at which of the three villages that grew into Calcutta?", ["Sutanuti", "Kalikata", "Gobindapur", "Chinsurah"], 0, "Job Charnock set up the Company's settlement at Sutanuti in 1690; with Kalikata and Gobindapur it grew into Calcutta."],
    ["Which country's flag is the only national flag that isn't rectangular or square?", ["Nepal", "Switzerland", "Vatican City", "Bhutan"], 0, "Nepal's flag is two stacked pennants. Switzerland and Vatican City have square flags."],
    ["The 'Hunter Commission' of 1882 was set up to look into what?", ["Education", "Famine", "The police", "Railways"], 0, "The Indian Education Commission under William Hunter reviewed education after Wood's Despatch of 1854."],
    ["Which Nobel laureate in Literature wrote the novel 'Snow' set in the Turkish city of Kars?", ["Orhan Pamuk", "Naguib Mahfouz", "Elif Shafak", "Yaşar Kemal"], 0, "Pamuk published 'Snow' (Kar) in 2002 and won the Nobel in 2006. Elif Shafak hasn't won the Nobel."],
    ["Who was the first Indian to be appointed to the Viceroy's Executive Council?", ["Satyendra Prasanna Sinha", "Gopal Krishna Gokhale", "Tej Bahadur Sapru", "Motilal Nehru"], 0, "SP Sinha became Law Member in 1909 after the Morley-Minto reforms. He later became the first Indian peer, Lord Sinha."],
    ["Which explorer led the first expedition to reach the South Pole, in December 1911?", ["Roald Amundsen", "Robert Falcon Scott", "Ernest Shackleton", "Richard Byrd"], 0, "Amundsen's Norwegian party arrived on 14 December 1911, five weeks before Scott, who died on the way back."],
    ["Which mineral is the main ore of aluminium?", ["Bauxite", "Haematite", "Galena", "Cinnabar"], 0, "Bauxite is refined to alumina and then smelted. Haematite is iron ore, galena lead ore and cinnabar mercury ore."],
  ]);

  // Fastest Finger First: put these in order
  D.fff.push(
    ["Arrange these Indian Prime Ministers in the order they first took office.", ["Lal Bahadur Shastri", "Morarji Desai", "Charan Singh", "Rajiv Gandhi"], [0, 1, 2, 3], "Shastri (1964), Morarji Desai (1977), Charan Singh (1979), Rajiv Gandhi (1984)."],
    ["Arrange these planets from closest to farthest from the Sun.", ["Mercury", "Earth", "Jupiter", "Neptune"], [0, 1, 2, 3], "Mercury, Earth, Jupiter, Neptune."],
    ["Arrange these units of weight from lightest to heaviest.", ["Gram", "Kilogram", "Quintal", "Tonne"], [0, 1, 2, 3], "Gram, kilogram, quintal (100 kg), tonne (1,000 kg)."],
    ["Arrange these events of the Indian freedom struggle in order.", ["Partition of Bengal", "Jallianwala Bagh massacre", "Dandi March", "Quit India Movement"], [0, 1, 2, 3], "Partition of Bengal (1905), Jallianwala Bagh massacre (1919), Dandi March (1930), Quit India Movement (1942)."],
    ["Arrange these Olympic host cities in order, earliest first.", ["Beijing", "London", "Rio de Janeiro", "Tokyo"], [0, 1, 2, 3], "Beijing (2008), London (2012), Rio de Janeiro (2016), Tokyo (2021, for 2020)."],
    ["Arrange these animals from lightest to heaviest.", ["Rabbit", "Dog (Labrador)", "Horse", "Elephant"], [0, 1, 2, 3], "Rabbit, Labrador (dog), horse, elephant."],
    ["Arrange these numbers from smallest to largest.", ["One lakh", "One million", "One crore", "One billion"], [0, 1, 2, 3], "One lakh (100,000), one million (10 lakh), one crore (10 million), one billion (100 crore)."],
  );
})();
