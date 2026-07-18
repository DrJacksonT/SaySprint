export const WORDS = {
  people: [
    "Astronaut", "Baker", "Detective", "Lifeguard", "Magician", "Pilot", "Referee", "Scientist", "Tour guide", "Veterinarian",
    "William Shakespeare", "Cleopatra", "Albert Einstein", "Frida Kahlo", "Nelson Mandela", "Amelia Earhart", "Marie Curie", "Leonardo da Vinci", "Usain Bolt", "Florence Nightingale",
    "Barber", "Carpenter", "Chef", "Dentist", "Firefighter", "Gardener", "Journalist", "Librarian", "Mechanic", "Photographer",
    "Pirate", "Queen", "Robot", "Superhero", "Vampire", "Wizard", "Cowboy", "Ninja", "Mermaid", "Ghost",
    "Neighbour", "Grandparent", "Best friend", "Bus driver", "Head teacher", "Film director", "Football coach", "Wedding guest", "Radio presenter", "Weather reporter",
  ],
  world: [
    "Airport", "Bakery", "Beach", "Castle", "Cinema", "Desert", "Forest", "Hospital", "Library", "Museum",
    "New York", "Paris", "Tokyo", "London", "Sydney", "Venice", "Cairo", "Barcelona", "Amsterdam", "Edinburgh",
    "Mount Everest", "The Moon", "Sahara Desert", "Amazon River", "North Pole", "Great Barrier Reef", "Grand Canyon", "Atlantic Ocean", "Stonehenge", "Niagara Falls",
    "Bus stop", "Campsite", "Farm", "Gym", "Harbour", "Island", "Kitchen", "Playground", "Restaurant", "Supermarket",
    "Attic", "Basement", "Balcony", "Classroom", "Concert hall", "Courtroom", "Garage", "Greenhouse", "Lighthouse", "Train station",
  ],
  things: [
    "Alarm clock", "Backpack", "Binoculars", "Candle", "Compass", "Doorbell", "Envelope", "Flashlight", "Guitar", "Headphones",
    "Kettle", "Ladder", "Magnifying glass", "Newspaper", "Paintbrush", "Passport", "Pillow", "Remote control", "Scissors", "Suitcase",
    "Toothbrush", "Umbrella", "Vacuum cleaner", "Wallet", "Wheelbarrow", "Zip", "Board game", "Camera", "Dice", "Fridge",
    "Hammer", "Key", "Laptop", "Mirror", "Oven glove", "Paperclip", "Rucksack", "Sunglasses", "Thermometer", "Trophy",
    "Water bottle", "Yo-yo", "Bookmark", "Chopsticks", "Drum", "Fire extinguisher", "Globe", "Helmet", "Microphone", "Tent",
  ],
  nature: [
    "Alligator", "Butterfly", "Cactus", "Dolphin", "Eagle", "Flamingo", "Giraffe", "Hedgehog", "Iguana", "Jellyfish",
    "Kangaroo", "Ladybird", "Mushroom", "Octopus", "Penguin", "Rhinoceros", "Seahorse", "Tiger", "Volcano", "Waterfall",
    "Avalanche", "Blizzard", "Cave", "Coral", "Earthquake", "Feather", "Glacier", "Hurricane", "Lightning", "Rainbow",
    "Raindrop", "Sand dune", "Snowflake", "Thunder", "Tornado", "Wave", "Acorn", "Bamboo", "Coconut", "Daisy",
    "Dandelion", "Fern", "Jungle", "Lobster", "Maple tree", "Peacock", "Pine cone", "Starfish", "Sunflower", "Walrus",
  ],
  actions: [
    "Applauding", "Bouncing", "Climbing", "Diving", "Escaping", "Floating", "Giggle", "Hiccup", "Juggling", "Kneeling",
    "Laughing", "Marching", "Nodding", "Opening", "Painting", "Quarrelling", "Recycling", "Skiing", "Tiptoeing", "Whispering",
    "Yawning", "Zooming", "Baking", "Cheering", "Dancing", "Fishing", "Gardening", "Hugging", "Ironing", "Knitting",
    "Listening", "Measuring", "Ordering", "Packing", "Reading", "Sewing", "Tickling", "Unlocking", "Waving", "Winking",
    "Blowing a kiss", "Brushing your teeth", "Catching a bus", "Crossing the road", "Making a sandwich", "Riding a bike", "Setting an alarm", "Taking a selfie", "Walking the dog", "Wrapping a present",
  ],
  wild: [
    "Birthday cake", "Bubble bath", "Cartwheel", "Disco ball", "Fancy dress", "Good luck", "Hot chocolate", "Invisible", "Jigsaw puzzle", "Karaoke",
    "Lucky charm", "Midnight", "Nightmare", "Olympic Games", "Popcorn", "Queue", "Roller coaster", "Secret", "Treasure map", "Unicorn",
    "Weekend", "X-ray", "Yearbook", "Zero", "April Fool", "Breakfast in bed", "Cloud nine", "Déjà vu", "Emergency exit", "Falling asleep",
    "Green with envy", "Half-time", "Ice cream van", "Jump scare", "Knock-knock joke", "Lost and found", "Magic trick", "Northern lights", "Optical illusion", "Pillow fight",
    "Red carpet", "Shooting star", "Time machine", "Undercover", "Victory lap", "Wi-Fi", "Young at heart", "Zombie apocalypse", "Fortune cookie", "Group chat",
  ],
};

export function randomWord(category, seen = [], random = Math.random) {
  const pool = WORDS[category] ?? WORDS.wild;
  const seenSet = new Set(seen);
  const available = pool.filter((word) => !seenSet.has(word));
  const source = available.length ? available : pool;
  return source[Math.floor(random() * source.length)];
}
