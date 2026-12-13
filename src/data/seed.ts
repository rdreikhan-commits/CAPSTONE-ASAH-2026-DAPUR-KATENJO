import type { AppState } from '../types';

export const createInitialState = (): AppState => ({
  "ingredients": [
    {
      "id": "ing_beras",
      "code": "BB-01",
      "name": "Beras Pandan Wangi",
      "unit": "g",
      "packInfo": "25 kg (25.000 g) @ Rp 350.000",
      "initialGram": 25000,
      "restockGram": 0,
      "minGram": 5000,
      "costPerGram": 14,
      "supplierId": "sup_1",
      "unitType": "RESTO",
      "usedGram": 7780,
      "wasteGram": 0
    },
    {
      "id": "ing_ayam",
      "code": "BB-02",
      "name": "Daging Ayam Segar Fillet/Potong",
      "unit": "g",
      "packInfo": "10 kg (10.000 g) @ Rp 380.000",
      "initialGram": 15000,
      "restockGram": 0,
      "minGram": 3000,
      "costPerGram": 38,
      "supplierId": "sup_2",
      "unitType": "RESTO",
      "usedGram": 5760,
      "wasteGram": 0
    },
    {
      "id": "ing_telur",
      "code": "BB-03",
      "name": "Telur Ayam Negeri",
      "unit": "g",
      "packInfo": "5 kg (5.000 g) @ Rp 140.000",
      "initialGram": 8000,
      "restockGram": 0,
      "minGram": 1500,
      "costPerGram": 28,
      "supplierId": "sup_2",
      "unitType": "RESTO",
      "usedGram": 2085,
      "wasteGram": 0
    },
    {
      "id": "ing_bumbu",
      "code": "BB-04",
      "name": "Bumbu Rempah, Kecap & Sambal",
      "unit": "g",
      "packInfo": "5 kg (5.000 g) @ Rp 200.000",
      "initialGram": 6000,
      "restockGram": 0,
      "minGram": 1000,
      "costPerGram": 40,
      "supplierId": "sup_1",
      "unitType": "RESTO",
      "usedGram": 1895,
      "wasteGram": 0
    },
    {
      "id": "ing_snack",
      "code": "BB-07",
      "name": "Kentang French Fries, Sosis & Nugget",
      "unit": "g",
      "packInfo": "8 kg (8.000 g) @ Rp 320.000",
      "initialGram": 10000,
      "restockGram": 0,
      "minGram": 1500,
      "costPerGram": 40,
      "supplierId": "sup_5",
      "unitType": "RESTO",
      "usedGram": 1080,
      "wasteGram": 0
    },
    {
      "id": "ing_mie",
      "code": "BB-08",
      "name": "Mie Telur Dapoer",
      "unit": "g",
      "packInfo": "5 kg (5.000 g) @ Rp 150.000",
      "initialGram": 6000,
      "restockGram": 0,
      "minGram": 1200,
      "costPerGram": 30,
      "supplierId": "sup_1",
      "unitType": "RESTO",
      "usedGram": 1800,
      "wasteGram": 0
    },
    {
      "id": "ba001",
      "code": "BA001",
      "name": "Gula Pasir / Simple Syrup",
      "unit": "g",
      "packInfo": "10 kg (10.000 g) @ Rp 200.000",
      "initialGram": 15000,
      "restockGram": 0,
      "minGram": 3000,
      "costPerGram": 20,
      "supplierId": "sup_1",
      "unitType": "CAFE",
      "usedGram": 8937.5,
      "wasteGram": 0
    },
    {
      "id": "ba002",
      "code": "BA002",
      "name": "Gula Merah / Aren (BJW)",
      "unit": "g",
      "packInfo": "5 kg (5.000 g) @ Rp 100.000",
      "initialGram": 5000,
      "restockGram": 0,
      "minGram": 1000,
      "costPerGram": 20,
      "supplierId": "sup_1",
      "unitType": "CAFE",
      "usedGram": 220,
      "wasteGram": 0
    },
    {
      "id": "ba004",
      "code": "BA004",
      "name": "Kopi Houseblend Espresso",
      "unit": "g",
      "packInfo": "1 kg (1.000 g) @ Rp 245.000",
      "initialGram": 3000,
      "restockGram": 1000,
      "minGram": 800,
      "costPerGram": 245,
      "supplierId": "sup_3",
      "unitType": "CAFE",
      "usedGram": 1542.5,
      "wasteGram": 0
    },
    {
      "id": "ba005",
      "code": "BA005",
      "name": "Kopi Single Origin Lokal",
      "unit": "g",
      "packInfo": "1 kg (1.000 g) @ Rp 450.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 450,
      "supplierId": "sup_3",
      "unitType": "CAFE",
      "usedGram": 159,
      "wasteGram": 0
    },
    {
      "id": "ba006",
      "code": "BA006",
      "name": "Bubuk Daun Thaitea",
      "unit": "g",
      "packInfo": "1 kg (1.000 g) @ Rp 165.000",
      "initialGram": 1000,
      "restockGram": 0,
      "minGram": 250,
      "costPerGram": 165,
      "supplierId": "sup_3",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "ba007",
      "code": "BA007",
      "name": "Bubuk Greentea",
      "unit": "g",
      "packInfo": "1 kg (1.000 g) @ Rp 260.000",
      "initialGram": 1000,
      "restockGram": 0,
      "minGram": 250,
      "costPerGram": 260,
      "supplierId": "sup_3",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "ba008",
      "code": "BA008",
      "name": "Daun Teh Seduh Katenjo",
      "unit": "g",
      "packInfo": "1 kg (1.000 g) @ Rp 100.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 300,
      "costPerGram": 100,
      "supplierId": "sup_3",
      "unitType": "CAFE",
      "usedGram": 64,
      "wasteGram": 0
    },
    {
      "id": "ba009",
      "code": "BA009",
      "name": "Sprite Soda Kaleng/Botol",
      "unit": "ml",
      "packInfo": "10 L (10.000 ml) @ Rp 100.000",
      "initialGram": 10000,
      "restockGram": 0,
      "minGram": 2000,
      "costPerGram": 10,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 530,
      "wasteGram": 0
    },
    {
      "id": "ba010",
      "code": "BA010",
      "name": "Chocolate Powder",
      "unit": "g",
      "packInfo": "1 kg (1.000 g) @ Rp 270.000",
      "initialGram": 1500,
      "restockGram": 0,
      "minGram": 300,
      "costPerGram": 270,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 36,
      "wasteGram": 0
    },
    {
      "id": "ba010b",
      "code": "BA010-C",
      "name": "Callebaut Milk Chocolate",
      "unit": "g",
      "packInfo": "1 kg (1.000 g) @ Rp 445.000",
      "initialGram": 1000,
      "restockGram": 0,
      "minGram": 250,
      "costPerGram": 445,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "ba011",
      "code": "BA011",
      "name": "Matcha Powder",
      "unit": "g",
      "packInfo": "1 kg (1.000 g) @ Rp 90.000",
      "initialGram": 1500,
      "restockGram": 0,
      "minGram": 300,
      "costPerGram": 90,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 150,
      "wasteGram": 0
    },
    {
      "id": "ba012",
      "code": "BA012",
      "name": "Taro Powder",
      "unit": "g",
      "packInfo": "1 kg (1.000 g) @ Rp 70.000",
      "initialGram": 1500,
      "restockGram": 0,
      "minGram": 300,
      "costPerGram": 70,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "ba013",
      "code": "BA013",
      "name": "Red Velvet Powder",
      "unit": "g",
      "packInfo": "1 kg (1.000 g) @ Rp 120.000",
      "initialGram": 1500,
      "restockGram": 0,
      "minGram": 300,
      "costPerGram": 120,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "ba014",
      "code": "BA014",
      "name": "Selai Strawberry Bar",
      "unit": "g",
      "packInfo": "1 kg (1.000 g) @ Rp 50.000",
      "initialGram": 1500,
      "restockGram": 0,
      "minGram": 300,
      "costPerGram": 50,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 100,
      "wasteGram": 0
    },
    {
      "id": "ba015",
      "code": "BA015",
      "name": "Air Galon / Mineral Bar",
      "unit": "ml",
      "packInfo": "10 Galon (190.000 ml) @ Rp 1.425.000",
      "initialGram": 95000,
      "restockGram": 0,
      "minGram": 15000,
      "costPerGram": 7.5,
      "supplierId": "sup_1",
      "unitType": "CAFE",
      "usedGram": 27485,
      "wasteGram": 0
    },
    {
      "id": "ba016",
      "code": "BA016",
      "name": "Es Crystal Bar",
      "unit": "g",
      "packInfo": "100 kg (100.000 g) @ Rp 100.000",
      "initialGram": 100000,
      "restockGram": 0,
      "minGram": 15000,
      "costPerGram": 1,
      "supplierId": "sup_5",
      "unitType": "CAFE",
      "usedGram": 23650,
      "wasteGram": 0
    },
    {
      "id": "ba017",
      "code": "BA017",
      "name": "Paper Filter V60",
      "unit": "pcs",
      "packInfo": "100 pcs @ Rp 100.000",
      "initialGram": 200,
      "restockGram": 0,
      "minGram": 40,
      "costPerGram": 1000,
      "supplierId": "sup_3",
      "unitType": "CAFE",
      "usedGram": 8,
      "wasteGram": 0
    },
    {
      "id": "ba018",
      "code": "BA018",
      "name": "Peach Kaleng",
      "unit": "g",
      "packInfo": "2 kg (2.000 g) @ Rp 120.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 60,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "ba019",
      "code": "BA019",
      "name": "Lychee Kaleng",
      "unit": "g",
      "packInfo": "2 kg (2.000 g) @ Rp 261.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 130.5,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 92,
      "wasteGram": 0
    },
    {
      "id": "ba020",
      "code": "BA020",
      "name": "Maxtea Lemon Tea Powder",
      "unit": "g",
      "packInfo": "2 kg (2.000 g) @ Rp 114.600",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 57.3,
      "supplierId": "sup_3",
      "unitType": "CAFE",
      "usedGram": 275,
      "wasteGram": 0
    },
    {
      "id": "ba021",
      "code": "BA021",
      "name": "Ovomaltine Crunchy",
      "unit": "g",
      "packInfo": "1 kg (1.000 g) @ Rp 220.500",
      "initialGram": 1000,
      "restockGram": 0,
      "minGram": 200,
      "costPerGram": 220.5,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "ba022",
      "code": "BA022",
      "name": "Garam Himalaya",
      "unit": "g",
      "packInfo": "500 g @ Rp 42.750",
      "initialGram": 500,
      "restockGram": 0,
      "minGram": 100,
      "costPerGram": 85.5,
      "supplierId": "sup_1",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "ba025",
      "code": "BA025",
      "name": "Saus Caramel Topping",
      "unit": "g",
      "packInfo": "1 kg (1.000 g) @ Rp 160.000",
      "initialGram": 1000,
      "restockGram": 0,
      "minGram": 200,
      "costPerGram": 160,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "ba027",
      "code": "BA027",
      "name": "Pocky Vanilla Garnish",
      "unit": "g",
      "packInfo": "500 g @ Rp 85.000",
      "initialGram": 600,
      "restockGram": 0,
      "minGram": 120,
      "costPerGram": 170,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "ba028",
      "code": "BA028",
      "name": "Caramel Crumble",
      "unit": "g",
      "packInfo": "1 kg (1.000 g) @ Rp 100.000",
      "initialGram": 1000,
      "restockGram": 0,
      "minGram": 200,
      "costPerGram": 100,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "bh001",
      "code": "BH001",
      "name": "Buah Alpukat Segar",
      "unit": "g",
      "packInfo": "5 kg (5.000 g) @ Rp 130.000",
      "initialGram": 5000,
      "restockGram": 0,
      "minGram": 1000,
      "costPerGram": 26,
      "supplierId": "sup_2",
      "unitType": "CAFE",
      "usedGram": 600,
      "wasteGram": 0
    },
    {
      "id": "bh008",
      "code": "BH008",
      "name": "Buah Naga Merah",
      "unit": "g",
      "packInfo": "5 kg (5.000 g) @ Rp 80.000",
      "initialGram": 5000,
      "restockGram": 0,
      "minGram": 1000,
      "costPerGram": 16,
      "supplierId": "sup_2",
      "unitType": "CAFE",
      "usedGram": 1000,
      "wasteGram": 0
    },
    {
      "id": "bh011",
      "code": "BH011",
      "name": "Buah Jambu Batu Merah",
      "unit": "g",
      "packInfo": "10 kg (10.000 g) @ Rp 160.000",
      "initialGram": 8000,
      "restockGram": 0,
      "minGram": 1500,
      "costPerGram": 16,
      "supplierId": "sup_2",
      "unitType": "CAFE",
      "usedGram": 3300,
      "wasteGram": 0
    },
    {
      "id": "bh016",
      "code": "BH016",
      "name": "Jeruk Peras Segar",
      "unit": "g",
      "packInfo": "10 kg (10.000 g) @ Rp 200.000",
      "initialGram": 8000,
      "restockGram": 0,
      "minGram": 1500,
      "costPerGram": 20,
      "supplierId": "sup_2",
      "unitType": "CAFE",
      "usedGram": 2400,
      "wasteGram": 0
    },
    {
      "id": "bh022",
      "code": "BH022",
      "name": "Jeruk Nipis / Lime Whole",
      "unit": "g",
      "packInfo": "2 kg (2.000 g) @ Rp 80.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 40,
      "supplierId": "sup_2",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "bh024",
      "code": "BH024",
      "name": "Buah Mangga Harum Manis",
      "unit": "g",
      "packInfo": "5 kg (5.000 g) @ Rp 175.000",
      "initialGram": 2000,
      "restockGram": 5000,
      "minGram": 1500,
      "costPerGram": 35,
      "supplierId": "sup_2",
      "unitType": "CAFE",
      "usedGram": 5618,
      "wasteGram": 0
    },
    {
      "id": "bh028",
      "code": "BH028",
      "name": "Buah Melon Segar",
      "unit": "g",
      "packInfo": "10 kg (10.000 g) @ Rp 150.000",
      "initialGram": 10000,
      "restockGram": 0,
      "minGram": 2000,
      "costPerGram": 15,
      "supplierId": "sup_2",
      "unitType": "CAFE",
      "usedGram": 4950,
      "wasteGram": 0
    },
    {
      "id": "bh029",
      "code": "BH029",
      "name": "Buah Nanas Segar",
      "unit": "g",
      "packInfo": "3 kg (3.000 g) @ Rp 33.000",
      "initialGram": 3000,
      "restockGram": 0,
      "minGram": 600,
      "costPerGram": 11,
      "supplierId": "sup_2",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "bh035",
      "code": "BH035",
      "name": "Pisang Tanduk Segar",
      "unit": "g",
      "packInfo": "5 kg (5.000 g) @ Rp 75.000",
      "initialGram": 5000,
      "restockGram": 0,
      "minGram": 1000,
      "costPerGram": 15,
      "supplierId": "sup_2",
      "unitType": "RESTO",
      "usedGram": 975,
      "wasteGram": 0
    },
    {
      "id": "bh038",
      "code": "BH038",
      "name": "Buah Sirsak Segar",
      "unit": "g",
      "packInfo": "5 kg (5.000 g) @ Rp 100.000",
      "initialGram": 5000,
      "restockGram": 0,
      "minGram": 1000,
      "costPerGram": 20,
      "supplierId": "sup_2",
      "unitType": "CAFE",
      "usedGram": 1200,
      "wasteGram": 0
    },
    {
      "id": "bh039",
      "code": "BH039",
      "name": "Strawberry Segar",
      "unit": "g",
      "packInfo": "5 kg (5.000 g) @ Rp 175.000",
      "initialGram": 5500,
      "restockGram": 0,
      "minGram": 1200,
      "costPerGram": 35,
      "supplierId": "sup_2",
      "unitType": "CAFE",
      "usedGram": 4420,
      "wasteGram": 0
    },
    {
      "id": "bh041",
      "code": "BH041",
      "name": "Air Lemon Impor",
      "unit": "ml",
      "packInfo": "2 L (2.000 ml) @ Rp 320.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 160,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 240,
      "wasteGram": 0
    },
    {
      "id": "bh043",
      "code": "BH043",
      "name": "Strawberry Frozen Garnish",
      "unit": "g",
      "packInfo": "2 kg (2.000 g) @ Rp 50.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 25,
      "supplierId": "sup_5",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "bh045",
      "code": "BH045",
      "name": "Lemon Impor Fresh Cut",
      "unit": "g",
      "packInfo": "3 kg (3.000 g) @ Rp 105.000",
      "initialGram": 3000,
      "restockGram": 0,
      "minGram": 600,
      "costPerGram": 35,
      "supplierId": "sup_2",
      "unitType": "CAFE",
      "usedGram": 330,
      "wasteGram": 0
    },
    {
      "id": "bm008",
      "code": "BM008",
      "name": "Jahe Merah/Emprit",
      "unit": "g",
      "packInfo": "2 kg (2.000 g) @ Rp 52.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 26,
      "supplierId": "sup_2",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "bm013",
      "code": "BM013",
      "name": "Kunyit Segar",
      "unit": "g",
      "packInfo": "2 kg (2.000 g) @ Rp 22.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 11,
      "supplierId": "sup_2",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "bm018",
      "code": "BM018",
      "name": "Sereh Segar",
      "unit": "g",
      "packInfo": "2 kg (2.000 g) @ Rp 70.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 35,
      "supplierId": "sup_2",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "sy021",
      "code": "SY021",
      "name": "Daun Mint Segar",
      "unit": "g",
      "packInfo": "1 kg (1.000 g) @ Rp 90.000",
      "initialGram": 1000,
      "restockGram": 0,
      "minGram": 250,
      "costPerGram": 90,
      "supplierId": "sup_2",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "sy042",
      "code": "SY042",
      "name": "Jeruk Nipis Sayur",
      "unit": "g",
      "packInfo": "2 kg (2.000 g) @ Rp 36.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 18,
      "supplierId": "sup_2",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "sy069",
      "code": "SY069",
      "name": "Pak Coy Segar",
      "unit": "g",
      "packInfo": "3 kg (3.000 g) @ Rp 24.000",
      "initialGram": 3000,
      "restockGram": 0,
      "minGram": 600,
      "costPerGram": 8,
      "supplierId": "sup_2",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "sy088",
      "code": "SY088",
      "name": "Timun Segar",
      "unit": "g",
      "packInfo": "3 kg (3.000 g) @ Rp 30.000",
      "initialGram": 3000,
      "restockGram": 0,
      "minGram": 600,
      "costPerGram": 10,
      "supplierId": "sup_2",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "dr004",
      "code": "DR004",
      "name": "Cheddar Cheese Parut",
      "unit": "g",
      "packInfo": "2 kg (2.000 g) @ Rp 125.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 62.5,
      "supplierId": "sup_5",
      "unitType": "RESTO",
      "usedGram": 450,
      "wasteGram": 0
    },
    {
      "id": "dr008",
      "code": "DR008",
      "name": "Ice Cream Diamond",
      "unit": "g",
      "packInfo": "8 kg (8.000 g) @ Rp 320.000",
      "initialGram": 8000,
      "restockGram": 0,
      "minGram": 1500,
      "costPerGram": 40,
      "supplierId": "sup_5",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "dr010",
      "code": "DR010",
      "name": "Susu UHT Full Cream (Diamond)",
      "unit": "ml",
      "packInfo": "12 Liter (12.000 ml) @ Rp 228.000",
      "initialGram": 12000,
      "restockGram": 12000,
      "minGram": 3000,
      "costPerGram": 19,
      "supplierId": "sup_5",
      "unitType": "CAFE",
      "usedGram": 6980,
      "wasteGram": 0
    },
    {
      "id": "dr016",
      "code": "DR016",
      "name": "Whipping Cream Beverage",
      "unit": "ml",
      "packInfo": "2 L (2.000 ml) @ Rp 230.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 115,
      "supplierId": "sup_5",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "dr018",
      "code": "DR018",
      "name": "Creamer Powder Bar",
      "unit": "g",
      "packInfo": "5 kg (5.000 g) @ Rp 270.000",
      "initialGram": 5000,
      "restockGram": 0,
      "minGram": 1000,
      "costPerGram": 54,
      "supplierId": "sup_5",
      "unitType": "CAFE",
      "usedGram": 835,
      "wasteGram": 0
    },
    {
      "id": "dr019",
      "code": "DR019",
      "name": "Susu Kental Manis (Bar)",
      "unit": "g",
      "packInfo": "10 kg (10.000 g) @ Rp 261.700",
      "initialGram": 10000,
      "restockGram": 0,
      "minGram": 2000,
      "costPerGram": 26.17,
      "supplierId": "sup_5",
      "unitType": "CAFE",
      "usedGram": 1980,
      "wasteGram": 0
    },
    {
      "id": "dr020",
      "code": "DR020",
      "name": "Millac Roselle Whipping",
      "unit": "ml",
      "packInfo": "5 L (5.000 ml) @ Rp 365.000",
      "initialGram": 5000,
      "restockGram": 0,
      "minGram": 1000,
      "costPerGram": 73,
      "supplierId": "sup_5",
      "unitType": "CAFE",
      "usedGram": 545,
      "wasteGram": 0
    },
    {
      "id": "dr021",
      "code": "DR021",
      "name": "Susu Free Lactose",
      "unit": "ml",
      "packInfo": "4 L (4.000 ml) @ Rp 150.000",
      "initialGram": 4000,
      "restockGram": 0,
      "minGram": 800,
      "costPerGram": 37.5,
      "supplierId": "sup_5",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "dr022",
      "code": "DR022",
      "name": "Yakult Botol",
      "unit": "pcs",
      "packInfo": "50 pcs @ Rp 125.000",
      "initialGram": 60,
      "restockGram": 0,
      "minGram": 15,
      "costPerGram": 2500,
      "supplierId": "sup_5",
      "unitType": "CAFE",
      "usedGram": 6,
      "wasteGram": 0
    },
    {
      "id": "sr001",
      "code": "SR001",
      "name": "Syrup Blue Lagoon / Blue Citrus",
      "unit": "ml",
      "packInfo": "2 L (2.000 ml) @ Rp 176.924",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 88.462,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 120,
      "wasteGram": 0
    },
    {
      "id": "sr002",
      "code": "SR002",
      "name": "Syrup Caramel",
      "unit": "ml",
      "packInfo": "2 L (2.000 ml) @ Rp 176.924",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 88.462,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 200,
      "wasteGram": 0
    },
    {
      "id": "sr003",
      "code": "SR003",
      "name": "Syrup Salted Caramel",
      "unit": "ml",
      "packInfo": "1 L (1.000 ml) @ Rp 111.000",
      "initialGram": 1000,
      "restockGram": 0,
      "minGram": 250,
      "costPerGram": 111,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "sr004",
      "code": "SR004",
      "name": "Syrup Hazelnut",
      "unit": "ml",
      "packInfo": "2 L (2.000 ml) @ Rp 176.924",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 88.462,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "sr005",
      "code": "SR005",
      "name": "Syrup Lemon",
      "unit": "ml",
      "packInfo": "2 L (2.000 ml) @ Rp 200.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 100,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 40,
      "wasteGram": 0
    },
    {
      "id": "sr006",
      "code": "SR006",
      "name": "Syrup Lychee",
      "unit": "ml",
      "packInfo": "2 L (2.000 ml) @ Rp 176.924",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 88.462,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 160,
      "wasteGram": 0
    },
    {
      "id": "sr008",
      "code": "SR008",
      "name": "Syrup Mango",
      "unit": "ml",
      "packInfo": "2 L (2.000 ml) @ Rp 200.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 100,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 150,
      "wasteGram": 0
    },
    {
      "id": "sr009",
      "code": "SR009",
      "name": "Syrup Mojito Mint",
      "unit": "ml",
      "packInfo": "2 L (2.000 ml) @ Rp 176.924",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 88.462,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 30,
      "wasteGram": 0
    },
    {
      "id": "sr011",
      "code": "SR011",
      "name": "Syrup Peach",
      "unit": "ml",
      "packInfo": "2 L (2.000 ml) @ Rp 222.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 111,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 195,
      "wasteGram": 0
    },
    {
      "id": "sr013",
      "code": "SR013",
      "name": "Syrup Strawberry",
      "unit": "ml",
      "packInfo": "2 L (2.000 ml) @ Rp 176.924",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 88.462,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 430,
      "wasteGram": 0
    },
    {
      "id": "sr014",
      "code": "SR014",
      "name": "Syrup Vanilla",
      "unit": "ml",
      "packInfo": "2 L (2.000 ml) @ Rp 176.924",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 88.462,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 140,
      "wasteGram": 0
    },
    {
      "id": "sr015",
      "code": "SR015",
      "name": "Syrup Pisang Susu",
      "unit": "ml",
      "packInfo": "1 L (1.000 ml) @ Rp 52.000",
      "initialGram": 1000,
      "restockGram": 0,
      "minGram": 250,
      "costPerGram": 52,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "gr050",
      "code": "GR050",
      "name": "Madu Sumbawa Asli",
      "unit": "g",
      "packInfo": "1 kg (1.000 g) @ Rp 150.000",
      "initialGram": 1000,
      "restockGram": 0,
      "minGram": 250,
      "costPerGram": 150,
      "supplierId": "sup_1",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "gr064",
      "code": "GR064",
      "name": "Palm Sugar Tabur",
      "unit": "g",
      "packInfo": "1 kg (1.000 g) @ Rp 60.800",
      "initialGram": 1000,
      "restockGram": 0,
      "minGram": 200,
      "costPerGram": 60.8,
      "supplierId": "sup_1",
      "unitType": "RESTO",
      "usedGram": 75,
      "wasteGram": 0
    },
    {
      "id": "gr159",
      "code": "GR159",
      "name": "Soda Water",
      "unit": "ml",
      "packInfo": "5 L (5.000 ml) @ Rp 120.000",
      "initialGram": 5000,
      "restockGram": 0,
      "minGram": 1000,
      "costPerGram": 24,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "gr160",
      "code": "GR160",
      "name": "Orange Syrup Mocktail",
      "unit": "ml",
      "packInfo": "2 L (2.000 ml) @ Rp 80.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 40,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "gr161",
      "code": "GR161",
      "name": "Ginger Syrup Mocktail",
      "unit": "ml",
      "packInfo": "2 L (2.000 ml) @ Rp 80.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 40,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "gr166",
      "code": "GR166",
      "name": "Mocca Syrup Frappuccino",
      "unit": "ml",
      "packInfo": "1 L (1.000 ml) @ Rp 160.000",
      "initialGram": 1000,
      "restockGram": 0,
      "minGram": 250,
      "costPerGram": 160,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "gr178",
      "code": "GR178",
      "name": "Grenadine Syrup",
      "unit": "ml",
      "packInfo": "1 L (1.000 ml) @ Rp 165.000",
      "initialGram": 1000,
      "restockGram": 0,
      "minGram": 250,
      "costPerGram": 165,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "gr192",
      "code": "GR192",
      "name": "Syrup Rose",
      "unit": "ml",
      "packInfo": "1 L (1.000 ml) @ Rp 111.000",
      "initialGram": 1000,
      "restockGram": 0,
      "minGram": 250,
      "costPerGram": 111,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "ds_bundcake",
      "code": "DS001",
      "name": "Bund Cake Red Velvet / Brownies",
      "unit": "pcs",
      "packInfo": "20 pcs @ Rp 80.000",
      "initialGram": 30,
      "restockGram": 0,
      "minGram": 6,
      "costPerGram": 4000,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 1,
      "wasteGram": 0
    },
    {
      "id": "ds_croissant",
      "code": "DS002",
      "name": "Croissant Butter Pastry",
      "unit": "pcs",
      "packInfo": "30 pcs @ Rp 40.000",
      "initialGram": 30,
      "restockGram": 0,
      "minGram": 6,
      "costPerGram": 1333.5,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "ds_wafel",
      "code": "DS003",
      "name": "Waffle Crisp Base",
      "unit": "pcs",
      "packInfo": "20 pcs @ Rp 30.000",
      "initialGram": 30,
      "restockGram": 0,
      "minGram": 6,
      "costPerGram": 1500,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "ds_whippy",
      "code": "DS004",
      "name": "Whippy Cream Dessert",
      "unit": "g",
      "packInfo": "2 kg (2.000 g) @ Rp 78.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 39,
      "supplierId": "sup_5",
      "unitType": "CAFE",
      "usedGram": 10,
      "wasteGram": 0
    },
    {
      "id": "ds_cheese",
      "code": "DS005",
      "name": "Cheese Cream Topping",
      "unit": "g",
      "packInfo": "2 kg (2.000 g) @ Rp 36.000",
      "initialGram": 2000,
      "restockGram": 0,
      "minGram": 400,
      "costPerGram": 18,
      "supplierId": "sup_5",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "ds_icecream",
      "code": "DS006",
      "name": "Ice Cream Dessert Scoop",
      "unit": "g",
      "packInfo": "5 kg (5.000 g) @ Rp 187.500",
      "initialGram": 5000,
      "restockGram": 0,
      "minGram": 1000,
      "costPerGram": 37.5,
      "supplierId": "sup_5",
      "unitType": "CAFE",
      "usedGram": 50,
      "wasteGram": 0
    },
    {
      "id": "ds_sprinkle",
      "code": "DS007",
      "name": "Mix Sprinkle Topping",
      "unit": "g",
      "packInfo": "1 box (30 porsi) @ Rp 40.000",
      "initialGram": 30,
      "restockGram": 0,
      "minGram": 6,
      "costPerGram": 1333,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "ds_hershey",
      "code": "DS008",
      "name": "Hershey Chocolate Syrup",
      "unit": "g",
      "packInfo": "1 kg (1.000 g) @ Rp 100.000",
      "initialGram": 1000,
      "restockGram": 0,
      "minGram": 200,
      "costPerGram": 100,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    },
    {
      "id": "ds_adonan",
      "code": "DS009",
      "name": "Adonan Pisang Goreng (Tepung, Butter Anchor, Gula)",
      "unit": "g",
      "packInfo": "1 batch (2.679 g / 20 porsi) @ Rp 59.008",
      "initialGram": 4000,
      "restockGram": 0,
      "minGram": 800,
      "costPerGram": 22.03,
      "supplierId": "sup_1",
      "unitType": "RESTO",
      "usedGram": 1500,
      "wasteGram": 0
    },
    {
      "id": "ds_tahu_mix",
      "code": "DS010",
      "name": "Tahu Putih, Bawang, Rawit & Tepung Bumbu",
      "unit": "g",
      "packInfo": "Paket 20 porsi @ Rp 65.700",
      "initialGram": 3000,
      "restockGram": 0,
      "minGram": 600,
      "costPerGram": 46.93,
      "supplierId": "sup_2",
      "unitType": "RESTO",
      "usedGram": 840,
      "wasteGram": 0
    },
    {
      "id": "ds_donut",
      "code": "DS011",
      "name": "Donut Classic Base",
      "unit": "pcs",
      "packInfo": "30 pcs @ Rp 69.000",
      "initialGram": 30,
      "restockGram": 0,
      "minGram": 6,
      "costPerGram": 2300,
      "supplierId": "sup_4",
      "unitType": "CAFE",
      "usedGram": 0,
      "wasteGram": 0
    }
  ],
  "menus": [
    {
      "id": "cof_1",
      "name": "V.60 Lokal",
      "category": "Coffee",
      "price": 23000,
      "cupCost": 0,
      "badge": "Manual Brew",
      "desc": "Seduhan manual single origin lokal 15g dengan paper filter V60.",
      "image": "/images/espresso.svg",
      "available": true,
      "soldCount": 8,
      "recipe": [
        {
          "ingId": "ba005",
          "gram": 15
        },
        {
          "ingId": "ba015",
          "gram": 200
        },
        {
          "ingId": "ba017",
          "gram": 1
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "cof_2",
      "name": "Kopi Tubruk",
      "category": "Coffee",
      "price": 21000,
      "cupCost": 0,
      "badge": "Klasik",
      "desc": "Kopi single origin 13g seduh tubruk autentik.",
      "image": "/images/espresso.svg",
      "available": true,
      "soldCount": 3,
      "recipe": [
        {
          "ingId": "ba005",
          "gram": 13
        },
        {
          "ingId": "ba015",
          "gram": 150
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "cof_3",
      "name": "Vietnam Drip",
      "category": "Coffee",
      "price": 17000,
      "cupCost": 0,
      "badge": "Favorit",
      "desc": "Espresso houseblend 15g diseduh lambat di atas susu kental manis.",
      "image": "/images/espresso.svg",
      "available": true,
      "soldCount": 8,
      "recipe": [
        {
          "ingId": "ba004",
          "gram": 15
        },
        {
          "ingId": "ba015",
          "gram": 100
        },
        {
          "ingId": "dr019",
          "gram": 30
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "cof_4",
      "name": "Espresso",
      "category": "Coffee",
      "price": 9000,
      "cupCost": 0,
      "badge": "Shot",
      "desc": "Ekstraksi murni 15g biji kopi houseblend Arabika-Robusta.",
      "image": "/images/espresso.svg",
      "available": true,
      "soldCount": 2,
      "recipe": [
        {
          "ingId": "ba004",
          "gram": 15
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "cof_5",
      "name": "Kopi Susu Classic",
      "category": "Coffee",
      "price": 19000,
      "cupCost": 500,
      "badge": "Terlaris",
      "desc": "Houseblend 12.5g dengan susu UHT Diamond, SKM, dan krimer gurih.",
      "image": "/images/kopi-susu.svg",
      "available": true,
      "soldCount": 19,
      "recipe": [
        {
          "ingId": "ba004",
          "gram": 12.5
        },
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "dr019",
          "gram": 25
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "dr018",
          "gram": 20
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "cof_6",
      "name": "Americano",
      "category": "Coffee",
      "price": 14000,
      "cupCost": 500,
      "badge": "Best Seller",
      "desc": "Espresso houseblend 15g segar dengan air mineral dan sentuhan gula.",
      "image": "/images/espresso.svg",
      "available": true,
      "soldCount": 31,
      "recipe": [
        {
          "ingId": "ba004",
          "gram": 15
        },
        {
          "ingId": "ba015",
          "gram": 150
        },
        {
          "ingId": "ba001",
          "gram": 10
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "cof_7",
      "name": "Ice Americano",
      "category": "Coffee",
      "price": 15000,
      "cupCost": 500,
      "badge": "Segar",
      "desc": "Americano dingin penuh es kristal dengan body kopi seimbang.",
      "image": "/images/espresso.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ba004",
          "gram": 15
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "ba001",
          "gram": 12.5
        },
        {
          "ingId": "ba015",
          "gram": 40
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "cof_8",
      "name": "Kopi Susu Gula Aren",
      "category": "Coffee",
      "price": 21000,
      "cupCost": 500,
      "badge": "Signature",
      "desc": "Espresso houseblend, UHT Diamond, creamer, Millac, dan gula merah aren.",
      "image": "/images/kopi-susu.svg",
      "available": true,
      "soldCount": 11,
      "recipe": [
        {
          "ingId": "ba004",
          "gram": 15
        },
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "dr018",
          "gram": 10
        },
        {
          "ingId": "dr020",
          "gram": 10
        },
        {
          "ingId": "ba002",
          "gram": 20
        },
        {
          "ingId": "ba016",
          "gram": 100
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "cof_9",
      "name": "Kopi Susu Gula Aren (Free Lactose)",
      "category": "Coffee",
      "price": 25000,
      "cupCost": 500,
      "badge": "Free Lactose",
      "desc": "Varian bebas laktosa menggunakan susu Free Lactose 100ml dan gula aren.",
      "image": "/images/kopi-susu.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ba004",
          "gram": 15
        },
        {
          "ingId": "dr021",
          "gram": 100
        },
        {
          "ingId": "dr018",
          "gram": 7.5
        },
        {
          "ingId": "dr020",
          "gram": 15
        },
        {
          "ingId": "ba002",
          "gram": 20
        },
        {
          "ingId": "ba016",
          "gram": 100
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "cof_10",
      "name": "Kopsus Karamel",
      "category": "Coffee",
      "price": 22000,
      "cupCost": 500,
      "badge": "Manis Creamy",
      "desc": "Kopi susu creamy dengan sirup caramel 20ml dan Millac Roselle.",
      "image": "/images/kopi-susu.svg",
      "available": true,
      "soldCount": 10,
      "recipe": [
        {
          "ingId": "ba004",
          "gram": 15
        },
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "sr002",
          "gram": 20
        },
        {
          "ingId": "dr018",
          "gram": 10
        },
        {
          "ingId": "dr020",
          "gram": 10
        },
        {
          "ingId": "ba016",
          "gram": 100
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "cof_11",
      "name": "Kopsus Vanilla",
      "category": "Coffee",
      "price": 22000,
      "cupCost": 500,
      "badge": "Aromatik",
      "desc": "Kopi susu houseblend lembut dengan sirup vanilla 20ml dan Millac.",
      "image": "/images/kopi-susu.svg",
      "available": true,
      "soldCount": 7,
      "recipe": [
        {
          "ingId": "ba004",
          "gram": 15
        },
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "sr014",
          "gram": 20
        },
        {
          "ingId": "dr018",
          "gram": 10
        },
        {
          "ingId": "dr020",
          "gram": 10
        },
        {
          "ingId": "ba016",
          "gram": 100
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "cof_12",
      "name": "Kopi Susu Hazelnut",
      "category": "Coffee",
      "price": 22000,
      "cupCost": 500,
      "badge": "Nutty",
      "desc": "Espresso 15g dipadukan susu UHT, krimer, dan sirup hazelnut.",
      "image": "/images/kopi-susu.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ba004",
          "gram": 15
        },
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "sr004",
          "gram": 20
        },
        {
          "ingId": "dr018",
          "gram": 10
        },
        {
          "ingId": "dr020",
          "gram": 10
        },
        {
          "ingId": "ba016",
          "gram": 100
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "cof_13",
      "name": "Kopsus Lungo",
      "category": "Coffee",
      "price": 11000,
      "cupCost": 500,
      "badge": "Ringan",
      "desc": "Ekstraksi lungo lembut dengan UHT Diamond, SKM, dan krimer.",
      "image": "/images/kopi-susu.svg",
      "available": true,
      "soldCount": 2,
      "recipe": [
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "dr019",
          "gram": 20
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "dr018",
          "gram": 10
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "cof_14",
      "name": "Moccacino",
      "category": "Coffee",
      "price": 21000,
      "cupCost": 500,
      "badge": "Choco Coffee",
      "desc": "Perpaduan houseblend 15g dengan bubuk cokelat premium dan susu.",
      "image": "/images/kopi-susu.svg",
      "available": true,
      "soldCount": 4,
      "recipe": [
        {
          "ingId": "ba004",
          "gram": 15
        },
        {
          "ingId": "ba010",
          "gram": 5
        },
        {
          "ingId": "dr019",
          "gram": 30
        },
        {
          "ingId": "dr010",
          "gram": 50
        },
        {
          "ingId": "ba016",
          "gram": 100
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "cof_15",
      "name": "Cappuccino",
      "category": "Coffee",
      "price": 15000,
      "cupCost": 500,
      "badge": "Klasik",
      "desc": "Espresso houseblend dengan susu steamed UHT dan foam lembut.",
      "image": "/images/kopi-susu.svg",
      "available": true,
      "soldCount": 10,
      "recipe": [
        {
          "ingId": "ba004",
          "gram": 15
        },
        {
          "ingId": "dr010",
          "gram": 50
        },
        {
          "ingId": "ba001",
          "gram": 10
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "cof_16",
      "name": "Coffeelatte",
      "category": "Coffee",
      "price": 18000,
      "cupCost": 500,
      "badge": "Silky",
      "desc": "Espresso houseblend dengan UHT Diamond 100ml yang seimbang.",
      "image": "/images/kopi-susu.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ba004",
          "gram": 15
        },
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "ba015",
          "gram": 40
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "cof_17",
      "name": "Affogato",
      "category": "Coffee",
      "price": 31000,
      "cupCost": 0,
      "badge": "Dessert Coffee",
      "desc": "150g Ice Cream Diamond disiram espresso houseblend hangat & cokelat.",
      "image": "/images/espresso.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ba004",
          "gram": 10
        },
        {
          "ingId": "dr008",
          "gram": 150
        },
        {
          "ingId": "ba010",
          "gram": 1
        },
        {
          "ingId": "ba016",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "cof_18",
      "name": "Cream Brulle Coffee",
      "category": "Coffee",
      "price": 22000,
      "cupCost": 500,
      "badge": "Creamy",
      "desc": "Kopi susu dengan salted caramel, vanilla syrup, dan whipping cream foam.",
      "image": "/images/kopi-susu.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ba004",
          "gram": 10
        },
        {
          "ingId": "dr018",
          "gram": 5
        },
        {
          "ingId": "sr014",
          "gram": 10
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "sr003",
          "gram": 10
        },
        {
          "ingId": "dr016",
          "gram": 20
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "cof_19",
      "name": "Kopi Cokot (Ovomaltine)",
      "category": "Coffee",
      "price": 27000,
      "cupCost": 500,
      "badge": "Spesial",
      "desc": "Racikan kopi susu dengan Ovomaltine 20g, Millac, dan sea salt Himalaya.",
      "image": "/images/kopi-susu.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ba004",
          "gram": 10
        },
        {
          "ingId": "ba022",
          "gram": 0.5
        },
        {
          "ingId": "dr019",
          "gram": 15
        },
        {
          "ingId": "ba021",
          "gram": 20
        },
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "dr020",
          "gram": 15
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mlk_1",
      "name": "Matcha Latte",
      "category": "Milk Base",
      "price": 17000,
      "cupCost": 500,
      "badge": "Terlaris",
      "desc": "Matcha powder 25g creamy dengan UHT Diamond, Millac, dan krimer.",
      "image": "/images/milk-base.svg",
      "available": true,
      "soldCount": 6,
      "recipe": [
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "ba011",
          "gram": 25
        },
        {
          "ingId": "dr020",
          "gram": 10
        },
        {
          "ingId": "dr018",
          "gram": 10
        },
        {
          "ingId": "dr019",
          "gram": 10
        },
        {
          "ingId": "ba016",
          "gram": 100
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mlk_2",
      "name": "Red Velvet Milk",
      "category": "Milk Base",
      "price": 19000,
      "cupCost": 500,
      "badge": "Favorit",
      "desc": "Minuman red velvet powder 25g lembut dengan susu segar & Millac.",
      "image": "/images/milk-base.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "ba013",
          "gram": 25
        },
        {
          "ingId": "dr020",
          "gram": 10
        },
        {
          "ingId": "dr018",
          "gram": 10
        },
        {
          "ingId": "dr019",
          "gram": 15
        },
        {
          "ingId": "ba016",
          "gram": 100
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mlk_3",
      "name": "Chocolate Milk",
      "category": "Milk Base",
      "price": 18000,
      "cupCost": 500,
      "badge": "Cokelat Pekat",
      "desc": "Bubuk cokelat premium 7g berpadu susu UHT dan Millac creamy.",
      "image": "/images/milk-base.svg",
      "available": true,
      "soldCount": 3,
      "recipe": [
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "ba010",
          "gram": 7
        },
        {
          "ingId": "dr020",
          "gram": 15
        },
        {
          "ingId": "dr018",
          "gram": 15
        },
        {
          "ingId": "dr019",
          "gram": 25
        },
        {
          "ingId": "ba016",
          "gram": 100
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mlk_4",
      "name": "Chocolate Hazelnut",
      "category": "Milk Base",
      "price": 20000,
      "cupCost": 500,
      "badge": "Nutty Choco",
      "desc": "Chocolate milk kaya rasa dengan sentuhan sirup hazelnut 25ml.",
      "image": "/images/milk-base.svg",
      "available": true,
      "soldCount": 1,
      "recipe": [
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "ba010",
          "gram": 5
        },
        {
          "ingId": "dr020",
          "gram": 10
        },
        {
          "ingId": "dr018",
          "gram": 10
        },
        {
          "ingId": "dr019",
          "gram": 15
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "sr004",
          "gram": 25
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mlk_5",
      "name": "Chocoberry",
      "category": "Milk Base",
      "price": 20000,
      "cupCost": 500,
      "badge": "Favorit",
      "desc": "Paduan cokelat lembut dengan kesegaran sirup strawberry 25ml.",
      "image": "/images/milk-base.svg",
      "available": true,
      "soldCount": 3,
      "recipe": [
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "ba010",
          "gram": 5
        },
        {
          "ingId": "dr020",
          "gram": 10
        },
        {
          "ingId": "dr018",
          "gram": 10
        },
        {
          "ingId": "dr019",
          "gram": 15
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "sr013",
          "gram": 25
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mlk_6",
      "name": "Choco Banana",
      "category": "Milk Base",
      "price": 19000,
      "cupCost": 500,
      "badge": "Manis",
      "desc": "Cokelat susu dengan aroma sirup pisang susu yang unik.",
      "image": "/images/milk-base.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "ba010",
          "gram": 3
        },
        {
          "ingId": "dr020",
          "gram": 10
        },
        {
          "ingId": "dr018",
          "gram": 10
        },
        {
          "ingId": "dr019",
          "gram": 10
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "sr015",
          "gram": 20
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mlk_7",
      "name": "Milky Strawberry",
      "category": "Milk Base",
      "price": 19000,
      "cupCost": 500,
      "badge": "Fruity Milk",
      "desc": "Susu UHT creamy dengan selai strawberry asli 25g dan sirup strawberry.",
      "image": "/images/milk-base.svg",
      "available": true,
      "soldCount": 4,
      "recipe": [
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "ba014",
          "gram": 25
        },
        {
          "ingId": "dr020",
          "gram": 10
        },
        {
          "ingId": "dr018",
          "gram": 10
        },
        {
          "ingId": "dr019",
          "gram": 15
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "sr013",
          "gram": 10
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mlk_8",
      "name": "Signature Callebaut (Tropical)",
      "category": "Milk Base",
      "price": 57000,
      "cupCost": 500,
      "badge": "Premium",
      "desc": "Cokelat Belgia Callebaut 30g dilelehkan dengan susu UHT dan Millac.",
      "image": "/images/milk-base.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "ba010b",
          "gram": 30
        },
        {
          "ingId": "dr020",
          "gram": 10
        },
        {
          "ingId": "dr018",
          "gram": 10
        },
        {
          "ingId": "ba016",
          "gram": 100
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mlk_9",
      "name": "Taro Latte",
      "category": "Milk Base",
      "price": 17000,
      "cupCost": 500,
      "badge": "Creamy",
      "desc": "Taro powder 25g wangi berpadu UHT Diamond dan krimer.",
      "image": "/images/milk-base.svg",
      "available": true,
      "soldCount": 2,
      "recipe": [
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "ba012",
          "gram": 25
        },
        {
          "ingId": "dr020",
          "gram": 10
        },
        {
          "ingId": "dr018",
          "gram": 10
        },
        {
          "ingId": "dr019",
          "gram": 15
        },
        {
          "ingId": "ba016",
          "gram": 100
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mlk_10",
      "name": "Thaitea Creamy",
      "category": "Milk Base",
      "price": 15000,
      "cupCost": 500,
      "badge": "Hemat",
      "desc": "Teh Thailand autentik 5g diseduh dengan susu UHT, krimer, dan SKM.",
      "image": "/images/milk-base.svg",
      "available": true,
      "soldCount": 2,
      "recipe": [
        {
          "ingId": "ba006",
          "gram": 5
        },
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "dr018",
          "gram": 20
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "dr019",
          "gram": 30
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mlk_11",
      "name": "Greentea Creamy",
      "category": "Milk Base",
      "price": 17000,
      "cupCost": 500,
      "badge": "Teh Susu",
      "desc": "Greentea Thailand 5g pekat dengan susu UHT dan krimer manis.",
      "image": "/images/milk-base.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ba007",
          "gram": 5
        },
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "dr018",
          "gram": 20
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "dr019",
          "gram": 30
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mlk_12",
      "name": "Mango Yakult",
      "category": "Milk Base",
      "price": 20000,
      "cupCost": 500,
      "badge": "Probiotik",
      "desc": "2 botol Yakult berpadu sirup mangga segar dan susu UHT.",
      "image": "/images/milk-base.svg",
      "available": true,
      "soldCount": 3,
      "recipe": [
        {
          "ingId": "dr010",
          "gram": 30
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "sr008",
          "gram": 20
        },
        {
          "ingId": "dr022",
          "gram": 2
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mlk_13",
      "name": "Strawberry Yakult",
      "category": "Milk Base",
      "price": 20000,
      "cupCost": 500,
      "badge": "Segar",
      "desc": "2 botol Yakult dengan sirup strawberry dan susu UHT dingin.",
      "image": "/images/milk-base.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "dr010",
          "gram": 30
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "sr013",
          "gram": 20
        },
        {
          "ingId": "dr022",
          "gram": 2
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mlk_14",
      "name": "Lychee Yakult",
      "category": "Milk Base",
      "price": 20000,
      "cupCost": 500,
      "badge": "Segar",
      "desc": "2 botol Yakult dengan sirup leci harum dan susu UHT.",
      "image": "/images/milk-base.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "dr010",
          "gram": 30
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "sr006",
          "gram": 20
        },
        {
          "ingId": "dr022",
          "gram": 2
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mlk_15",
      "name": "Lemon Yakult",
      "category": "Milk Base",
      "price": 20000,
      "cupCost": 500,
      "badge": "Asam Manis",
      "desc": "2 botol Yakult dengan sirup lemon segar dan susu UHT.",
      "image": "/images/milk-base.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "dr010",
          "gram": 30
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "sr005",
          "gram": 20
        },
        {
          "ingId": "dr022",
          "gram": 2
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "jui_1",
      "name": "Mangga Juice",
      "category": "Juice",
      "price": 15000,
      "cupCost": 500,
      "badge": "Best Seller",
      "desc": "100g buah mangga harum manis segar diblender halus dengan gula asli.",
      "image": "/images/juice.svg",
      "available": true,
      "soldCount": 56,
      "recipe": [
        {
          "ingId": "bh024",
          "gram": 100
        },
        {
          "ingId": "ba001",
          "gram": 25
        },
        {
          "ingId": "ba016",
          "gram": 50
        },
        {
          "ingId": "ba015",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "jui_2",
      "name": "Strawberry Juice Fresh",
      "category": "Juice",
      "price": 15000,
      "cupCost": 500,
      "badge": "Terlaris",
      "desc": "100g buah strawberry segar dipadu susu kental manis yang lembut.",
      "image": "/images/juice.svg",
      "available": true,
      "soldCount": 43,
      "recipe": [
        {
          "ingId": "bh039",
          "gram": 100
        },
        {
          "ingId": "ba001",
          "gram": 50
        },
        {
          "ingId": "ba016",
          "gram": 50
        },
        {
          "ingId": "ba015",
          "gram": 75
        },
        {
          "ingId": "dr019",
          "gram": 20
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "jui_3",
      "name": "Es Jeruk Peras",
      "category": "Juice",
      "price": 11000,
      "cupCost": 500,
      "badge": "Hemat",
      "desc": "Perasan jeruk segar 60g dengan gula pasir dan es kristal.",
      "image": "/images/juice.svg",
      "available": true,
      "soldCount": 40,
      "recipe": [
        {
          "ingId": "bh016",
          "gram": 60
        },
        {
          "ingId": "ba001",
          "gram": 25
        },
        {
          "ingId": "ba016",
          "gram": 50
        },
        {
          "ingId": "ba015",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "jui_4",
      "name": "Guava Juice",
      "category": "Juice",
      "price": 13000,
      "cupCost": 500,
      "badge": "Segar",
      "desc": "100g jambu batu merah segar kaya vitamin C.",
      "image": "/images/juice.svg",
      "available": true,
      "soldCount": 33,
      "recipe": [
        {
          "ingId": "bh011",
          "gram": 100
        },
        {
          "ingId": "ba001",
          "gram": 25
        },
        {
          "ingId": "ba016",
          "gram": 50
        },
        {
          "ingId": "ba015",
          "gram": 75
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "jui_5",
      "name": "Melon Juice",
      "category": "Juice",
      "price": 12000,
      "cupCost": 500,
      "badge": "Segar",
      "desc": "150g buah melon manis dingin menyegarkan tenggorokan.",
      "image": "/images/juice.svg",
      "available": true,
      "soldCount": 33,
      "recipe": [
        {
          "ingId": "bh028",
          "gram": 150
        },
        {
          "ingId": "ba001",
          "gram": 25
        },
        {
          "ingId": "ba016",
          "gram": 50
        },
        {
          "ingId": "ba015",
          "gram": 75
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "jui_6",
      "name": "Sirsak Juice",
      "category": "Juice",
      "price": 13000,
      "cupCost": 500,
      "badge": "Asam Manis",
      "desc": "100g daging buah sirsak segar lembut dan menyejukkan.",
      "image": "/images/juice.svg",
      "available": true,
      "soldCount": 12,
      "recipe": [
        {
          "ingId": "bh038",
          "gram": 100
        },
        {
          "ingId": "ba001",
          "gram": 25
        },
        {
          "ingId": "ba016",
          "gram": 50
        },
        {
          "ingId": "ba015",
          "gram": 100
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "jui_7",
      "name": "Dragon Fruits Juice",
      "category": "Juice",
      "price": 13000,
      "cupCost": 500,
      "badge": "Antioksidan",
      "desc": "100g buah naga merah segar tanpa pewarna tambahan.",
      "image": "/images/juice.svg",
      "available": true,
      "soldCount": 10,
      "recipe": [
        {
          "ingId": "bh008",
          "gram": 100
        },
        {
          "ingId": "ba001",
          "gram": 25
        },
        {
          "ingId": "ba016",
          "gram": 50
        },
        {
          "ingId": "ba015",
          "gram": 70
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "jui_8",
      "name": "Alpukat Juice",
      "category": "Juice",
      "price": 18000,
      "cupCost": 500,
      "badge": "Creamy",
      "desc": "100g alpukat mentega lembut dengan susu kental manis.",
      "image": "/images/juice.svg",
      "available": true,
      "soldCount": 6,
      "recipe": [
        {
          "ingId": "bh001",
          "gram": 100
        },
        {
          "ingId": "ba001",
          "gram": 25
        },
        {
          "ingId": "ba016",
          "gram": 50
        },
        {
          "ingId": "ba015",
          "gram": 75
        },
        {
          "ingId": "dr019",
          "gram": 15
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "jui_9",
      "name": "Ice Lemon Fresh",
      "category": "Juice",
      "price": 12000,
      "cupCost": 500,
      "badge": "Zesty",
      "desc": "Es lemon menyegarkan dengan sirup lemon 25ml dan gula asli.",
      "image": "/images/juice.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "sr005",
          "gram": 25
        },
        {
          "ingId": "ba001",
          "gram": 25
        },
        {
          "ingId": "ba016",
          "gram": 50
        },
        {
          "ingId": "ba015",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "jui_10",
      "name": "Healthy Green Juice",
      "category": "Juice",
      "price": 14000,
      "cupCost": 500,
      "badge": "Healthy",
      "desc": "Pak coy 100g, timun 100g, nanas, dan perasan jeruk nipis.",
      "image": "/images/juice.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "sy069",
          "gram": 100
        },
        {
          "ingId": "ba001",
          "gram": 70
        },
        {
          "ingId": "ba016",
          "gram": 50
        },
        {
          "ingId": "sy042",
          "gram": 20
        },
        {
          "ingId": "bh029",
          "gram": 10
        },
        {
          "ingId": "sy088",
          "gram": 100
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "tea_1",
      "name": "Es Teh Manis",
      "category": "Tea",
      "price": 8000,
      "cupCost": 500,
      "badge": "Hemat Pelajar",
      "desc": "Teh seduh klasik Katenjo dengan gula pasir asli dan es kristal.",
      "image": "/images/teh-leci.svg",
      "available": true,
      "soldCount": 39,
      "recipe": [
        {
          "ingId": "ba008",
          "gram": 1
        },
        {
          "ingId": "ba001",
          "gram": 30
        },
        {
          "ingId": "ba016",
          "gram": 50
        },
        {
          "ingId": "ba015",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "tea_2",
      "name": "Ice Lemon Tea",
      "category": "Tea",
      "price": 13000,
      "cupCost": 500,
      "badge": "Favorit",
      "desc": "Racikan teh lemon tea dengan irisan buah lemon impor segar 30g.",
      "image": "/images/teh-leci.svg",
      "available": true,
      "soldCount": 11,
      "recipe": [
        {
          "ingId": "ba020",
          "gram": 25
        },
        {
          "ingId": "ba001",
          "gram": 15
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "ba015",
          "gram": 100
        },
        {
          "ingId": "ba008",
          "gram": 1
        },
        {
          "ingId": "bh045",
          "gram": 30
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "tea_3",
      "name": "Lychee Tea",
      "category": "Tea",
      "price": 13000,
      "cupCost": 500,
      "badge": "Segar",
      "desc": "Teh dingin wangi dengan sirup leci 20ml dan topping buah leci utuh.",
      "image": "/images/teh-leci.svg",
      "available": true,
      "soldCount": 8,
      "recipe": [
        {
          "ingId": "ba008",
          "gram": 1
        },
        {
          "ingId": "ba001",
          "gram": 15
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "ba019",
          "gram": 11.5
        },
        {
          "ingId": "sr006",
          "gram": 20
        },
        {
          "ingId": "ba015",
          "gram": 100
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "tea_4",
      "name": "Strawberry Tea",
      "category": "Tea",
      "price": 13000,
      "cupCost": 500,
      "badge": "Fruity",
      "desc": "Teh dingin dengan potongan buah strawberry segar 20g dan sirup.",
      "image": "/images/teh-leci.svg",
      "available": true,
      "soldCount": 6,
      "recipe": [
        {
          "ingId": "bh039",
          "gram": 20
        },
        {
          "ingId": "ba001",
          "gram": 15
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "sr013",
          "gram": 20
        },
        {
          "ingId": "ba015",
          "gram": 100
        },
        {
          "ingId": "ba008",
          "gram": 1
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "tea_5",
      "name": "Peach Tea",
      "category": "Tea",
      "price": 13000,
      "cupCost": 500,
      "badge": "Aromatik",
      "desc": "Teh seduh dengan sirup peach 20ml dan irisan buah peach kaleng.",
      "image": "/images/teh-leci.svg",
      "available": true,
      "soldCount": 1,
      "recipe": [
        {
          "ingId": "ba008",
          "gram": 1
        },
        {
          "ingId": "ba001",
          "gram": 15
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "sr011",
          "gram": 20
        },
        {
          "ingId": "ba015",
          "gram": 100
        },
        {
          "ingId": "ba018",
          "gram": 11.5
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "tea_6",
      "name": "Rose Tea",
      "category": "Tea",
      "price": 13000,
      "cupCost": 500,
      "badge": "Floral",
      "desc": "Teh wangi dengan sirup bunga mawar 20ml yang menenangkan.",
      "image": "/images/teh-leci.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ba008",
          "gram": 1
        },
        {
          "ingId": "ba001",
          "gram": 35
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "gr192",
          "gram": 20
        },
        {
          "ingId": "ba015",
          "gram": 100
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "tea_7",
      "name": "Herb Tea (Rempah Madu)",
      "category": "Tea",
      "price": 17000,
      "cupCost": 500,
      "badge": "Hangat",
      "desc": "Seduhan jahe, kunyit, sereh, teh dan madu Sumbawa asli 30g.",
      "image": "/images/teh-leci.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "bm013",
          "gram": 10
        },
        {
          "ingId": "bm008",
          "gram": 10
        },
        {
          "ingId": "bm018",
          "gram": 10
        },
        {
          "ingId": "ba008",
          "gram": 1
        },
        {
          "ingId": "gr050",
          "gram": 30
        },
        {
          "ingId": "ba015",
          "gram": 100
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mck_1",
      "name": "Redpresso",
      "category": "Mocktail",
      "price": 21000,
      "cupCost": 1100,
      "badge": "Signature",
      "desc": "Mocktail kopi houseblend 10g dengan sirup strawberry dan peach.",
      "image": "/images/mocktail.svg",
      "available": true,
      "soldCount": 9,
      "recipe": [
        {
          "ingId": "ba004",
          "gram": 10
        },
        {
          "ingId": "sr013",
          "gram": 15
        },
        {
          "ingId": "sr011",
          "gram": 15
        },
        {
          "ingId": "ba015",
          "gram": 10
        },
        {
          "ingId": "ba001",
          "gram": 2.5
        },
        {
          "ingId": "ba016",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mck_2",
      "name": "Mazagran",
      "category": "Mocktail",
      "price": 21000,
      "cupCost": 1100,
      "badge": "Citrus Coffee",
      "desc": "Espresso 10g dipadukan air lemon impor 30ml dan gula segar.",
      "image": "/images/mocktail.svg",
      "available": true,
      "soldCount": 6,
      "recipe": [
        {
          "ingId": "ba004",
          "gram": 10
        },
        {
          "ingId": "bh041",
          "gram": 30
        },
        {
          "ingId": "ba001",
          "gram": 10
        },
        {
          "ingId": "ba015",
          "gram": 20
        },
        {
          "ingId": "ba016",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mck_3",
      "name": "Peach Punch",
      "category": "Mocktail",
      "price": 20000,
      "cupCost": 1100,
      "badge": "Sparkling",
      "desc": "Paduan soda Sprite dengan sirup lemon, peach, dan strawberry.",
      "image": "/images/mocktail.svg",
      "available": true,
      "soldCount": 4,
      "recipe": [
        {
          "ingId": "sr005",
          "gram": 10
        },
        {
          "ingId": "sr011",
          "gram": 15
        },
        {
          "ingId": "sr013",
          "gram": 15
        },
        {
          "ingId": "ba009",
          "gram": 20
        },
        {
          "ingId": "ba016",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mck_4",
      "name": "Blue Ocean",
      "category": "Mocktail",
      "price": 23000,
      "cupCost": 1100,
      "badge": "Favorit",
      "desc": "Mocktail biru tropis dari Blue Lagoon, Mango, Mojito Mint & Sprite.",
      "image": "/images/mocktail.svg",
      "available": true,
      "soldCount": 3,
      "recipe": [
        {
          "ingId": "sr008",
          "gram": 20
        },
        {
          "ingId": "sr001",
          "gram": 20
        },
        {
          "ingId": "sr009",
          "gram": 10
        },
        {
          "ingId": "ba009",
          "gram": 150
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mck_5",
      "name": "Starry Night",
      "category": "Mocktail",
      "price": 25000,
      "cupCost": 1100,
      "badge": "Creamy Citrus",
      "desc": "Mocktail layered Blue Lagoon, UHT, air lemon impor, Millac & mangga.",
      "image": "/images/mocktail.svg",
      "available": true,
      "soldCount": 3,
      "recipe": [
        {
          "ingId": "sr001",
          "gram": 20
        },
        {
          "ingId": "sr008",
          "gram": 10
        },
        {
          "ingId": "dr010",
          "gram": 30
        },
        {
          "ingId": "bh041",
          "gram": 20
        },
        {
          "ingId": "dr020",
          "gram": 30
        },
        {
          "ingId": "bh024",
          "gram": 6
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mck_6",
      "name": "Licia Rosa",
      "category": "Mocktail",
      "price": 25000,
      "cupCost": 1100,
      "badge": "Estetik",
      "desc": "Layer manis sirup leci, strawberry, Millac creamy, dan buah strawberry.",
      "image": "/images/mocktail.svg",
      "available": true,
      "soldCount": 2,
      "recipe": [
        {
          "ingId": "sr006",
          "gram": 20
        },
        {
          "ingId": "sr013",
          "gram": 10
        },
        {
          "ingId": "dr010",
          "gram": 30
        },
        {
          "ingId": "ba001",
          "gram": 10
        },
        {
          "ingId": "dr020",
          "gram": 30
        },
        {
          "ingId": "bh043",
          "gram": 6
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mck_7",
      "name": "Mangoon",
      "category": "Mocktail",
      "price": 18000,
      "cupCost": 1100,
      "badge": "Tropis",
      "desc": "Sirup mangga dan blue lagoon dengan susu UHT creamy segar.",
      "image": "/images/mocktail.svg",
      "available": true,
      "soldCount": 1,
      "recipe": [
        {
          "ingId": "sr001",
          "gram": 15
        },
        {
          "ingId": "sr008",
          "gram": 15
        },
        {
          "ingId": "dr010",
          "gram": 50
        },
        {
          "ingId": "ba001",
          "gram": 2.5
        },
        {
          "ingId": "ba016",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mck_8",
      "name": "Lemon Squash",
      "category": "Mocktail",
      "price": 19000,
      "cupCost": 500,
      "badge": "Soda Segar",
      "desc": "Soda Sprite 150ml dengan perasan air lemon impor 20ml & sirup lemon.",
      "image": "/images/mocktail.svg",
      "available": true,
      "soldCount": 1,
      "recipe": [
        {
          "ingId": "bh041",
          "gram": 20
        },
        {
          "ingId": "ba001",
          "gram": 30
        },
        {
          "ingId": "ba016",
          "gram": 50
        },
        {
          "ingId": "sr005",
          "gram": 10
        },
        {
          "ingId": "ba009",
          "gram": 150
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mck_9",
      "name": "Strawberry Squash",
      "category": "Mocktail",
      "price": 15000,
      "cupCost": 500,
      "badge": "Hemat",
      "desc": "Soda Sprite dingin dengan sirup strawberry 20ml yang menyegarkan.",
      "image": "/images/mocktail.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "sr013",
          "gram": 20
        },
        {
          "ingId": "ba001",
          "gram": 15
        },
        {
          "ingId": "ba016",
          "gram": 50
        },
        {
          "ingId": "ba009",
          "gram": 150
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mck_10",
      "name": "The Virgin Mojito",
      "category": "Mocktail",
      "price": 18000,
      "cupCost": 1100,
      "badge": "Minty",
      "desc": "Jeruk nipis, daun mint segar, sirup lemon & soda water dingin.",
      "image": "/images/mocktail.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "bh022",
          "gram": 30
        },
        {
          "ingId": "sy021",
          "gram": 10
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "gr159",
          "gram": 50
        },
        {
          "ingId": "sr005",
          "gram": 20
        },
        {
          "ingId": "ba001",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mck_11",
      "name": "Katenjo Clean",
      "category": "Mocktail",
      "price": 18000,
      "cupCost": 1100,
      "badge": "Citrus",
      "desc": "Orange & strawberry syrup berpadu soda water & daun mint segar.",
      "image": "/images/mocktail.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "gr160",
          "gram": 30
        },
        {
          "ingId": "sy021",
          "gram": 10
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "gr159",
          "gram": 50
        },
        {
          "ingId": "sr013",
          "gram": 20
        },
        {
          "ingId": "ba001",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mck_12",
      "name": "Blue Green Line",
      "category": "Mocktail",
      "price": 21000,
      "cupCost": 1100,
      "badge": "Tropical",
      "desc": "Sirup blue citrus, lemon, daun mint, dan soda water berkilau.",
      "image": "/images/mocktail.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "sr001",
          "gram": 20
        },
        {
          "ingId": "sy021",
          "gram": 10
        },
        {
          "ingId": "ba016",
          "gram": 100
        },
        {
          "ingId": "gr159",
          "gram": 50
        },
        {
          "ingId": "sr005",
          "gram": 20
        },
        {
          "ingId": "ba001",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "des_1",
      "name": "Ice Cream Caramel",
      "category": "Dessert",
      "price": 17000,
      "cupCost": 0,
      "badge": "Sweet",
      "desc": "150g Ice Cream Diamond dengan saus caramel, crumble renyah & Pocky.",
      "image": "/images/dessert.svg",
      "available": true,
      "soldCount": 4,
      "recipe": [
        {
          "ingId": "dr008",
          "gram": 150
        },
        {
          "ingId": "ba025",
          "gram": 15
        },
        {
          "ingId": "ba028",
          "gram": 10
        },
        {
          "ingId": "ba027",
          "gram": 6
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "des_2",
      "name": "Red Velvet Ice Cream",
      "category": "Dessert",
      "price": 27000,
      "cupCost": 0,
      "badge": "Favorit",
      "desc": "Bund cake Red Velvet hangat dengan whippy cream, cheese cream & es krim.",
      "image": "/images/dessert.svg",
      "available": true,
      "soldCount": 3,
      "recipe": [
        {
          "ingId": "ds_bundcake",
          "gram": 1
        },
        {
          "ingId": "ds_whippy",
          "gram": 50
        },
        {
          "ingId": "ds_cheese",
          "gram": 50
        },
        {
          "ingId": "ds_icecream",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "des_3",
      "name": "Brownies Ice Cream",
      "category": "Dessert",
      "price": 20000,
      "cupCost": 0,
      "badge": "Best Seller",
      "desc": "Brownies cake cokelat dengan whippy cream dan scoop es krim vanilla.",
      "image": "/images/dessert.svg",
      "available": true,
      "soldCount": 5,
      "recipe": [
        {
          "ingId": "ds_bundcake",
          "gram": 1
        },
        {
          "ingId": "ds_whippy",
          "gram": 10
        },
        {
          "ingId": "ds_icecream",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "des_4",
      "name": "Croissant Ice Cream",
      "category": "Dessert",
      "price": 23000,
      "cupCost": 0,
      "badge": "Bakery",
      "desc": "2 pcs croissant panggang renyah dengan whippy cream, cheese & es krim.",
      "image": "/images/dessert.svg",
      "available": true,
      "soldCount": 2,
      "recipe": [
        {
          "ingId": "ds_croissant",
          "gram": 2
        },
        {
          "ingId": "ds_whippy",
          "gram": 50
        },
        {
          "ingId": "ds_cheese",
          "gram": 50
        },
        {
          "ingId": "ds_icecream",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "des_5",
      "name": "Waffle Ice Cream",
      "category": "Dessert",
      "price": 12000,
      "cupCost": 0,
      "badge": "Hemat",
      "desc": "Waffle renyah hangat bertopping whippy cream & scoop es krim.",
      "image": "/images/dessert.svg",
      "available": true,
      "soldCount": 4,
      "recipe": [
        {
          "ingId": "ds_wafel",
          "gram": 1
        },
        {
          "ingId": "ds_whippy",
          "gram": 10
        },
        {
          "ingId": "ds_icecream",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "des_6",
      "name": "Top Sundae Ice Cream",
      "category": "Dessert",
      "price": 22000,
      "cupCost": 0,
      "badge": "Sundae",
      "desc": "80g Ice Cream dengan whippy cream, Hershey chocolate syrup & sprinkle.",
      "image": "/images/dessert.svg",
      "available": true,
      "soldCount": 2,
      "recipe": [
        {
          "ingId": "ds_sprinkle",
          "gram": 1
        },
        {
          "ingId": "ds_whippy",
          "gram": 50
        },
        {
          "ingId": "ds_hershey",
          "gram": 10
        },
        {
          "ingId": "ds_icecream",
          "gram": 80
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "des_7",
      "name": "Pisang Goreng Katenjo",
      "category": "Dessert",
      "price": 17000,
      "cupCost": 0,
      "badge": "Teman Nugas",
      "desc": "Pisang tanduk goreng adonan butter crispy dengan SKM, keju & palm sugar.",
      "image": "/images/mix-platter.svg",
      "available": true,
      "soldCount": 9,
      "recipe": [
        {
          "ingId": "bh035",
          "gram": 65
        },
        {
          "ingId": "ds_adonan",
          "gram": 100
        },
        {
          "ingId": "dr019",
          "gram": 5
        },
        {
          "ingId": "dr004",
          "gram": 30
        },
        {
          "ingId": "gr064",
          "gram": 5
        }
      ],
      "stockMode": "ETALASE_BATCH"
    },
    {
      "id": "des_8",
      "name": "Tahu Lada Garam",
      "category": "Dessert",
      "price": 17000,
      "cupCost": 0,
      "badge": "Camilan Gurih",
      "desc": "Tahu krispi tumis bawang putih, cabai rawit, dan daun bawang.",
      "image": "/images/mix-platter.svg",
      "available": true,
      "soldCount": 8,
      "recipe": [
        {
          "ingId": "ds_tahu_mix",
          "gram": 70
        }
      ],
      "stockMode": "ETALASE_BATCH"
    },
    {
      "id": "des_9",
      "name": "Donut Classic",
      "category": "Dessert",
      "price": 7000,
      "cupCost": 0,
      "badge": "Hemat",
      "desc": "Donat empuk klasik cocok menemani kopi hangat atau es teh.",
      "image": "/images/dessert.svg",
      "available": true,
      "soldCount": 6,
      "recipe": [
        {
          "ingId": "ds_donut",
          "gram": 1
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_1",
      "name": "Paket Ayam Bakar Katendjo",
      "category": "Makanan",
      "price": 18000,
      "cupCost": 0,
      "badge": "Terlaris",
      "desc": "Nasi hangat, ayam bakar bumbu rempah, sambal terasi segar & lalapan.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 42,
      "recipe": [
        {
          "ingId": "ing_beras",
          "gram": 160
        },
        {
          "ingId": "ing_ayam",
          "gram": 180
        },
        {
          "ingId": "ing_bumbu",
          "gram": 35
        }
      ],
      "stockMode": "ETALASE_BATCH"
    },
    {
      "id": "mkn_2",
      "name": "Nasi Goreng Spesial Sate",
      "category": "Makanan",
      "price": 16000,
      "cupCost": 0,
      "badge": "Favorit Mahasiswa",
      "desc": "Nasi goreng kampung, telur mata sapi, potongan ayam & bumbu rempah.",
      "image": "/images/nasi-goreng.svg",
      "available": true,
      "soldCount": 38,
      "recipe": [
        {
          "ingId": "ing_beras",
          "gram": 180
        },
        {
          "ingId": "ing_telur",
          "gram": 60
        },
        {
          "ingId": "ing_ayam",
          "gram": 60
        },
        {
          "ingId": "ing_bumbu",
          "gram": 25
        }
      ],
      "stockMode": "ETALASE_BATCH"
    },
    {
      "id": "mkn_3",
      "name": "Mie Tek-Tek Goreng Katendjo",
      "category": "Makanan",
      "price": 14000,
      "cupCost": 0,
      "badge": "Porsi Kenyang",
      "desc": "Mie telur kenyal, telur orak-arik & bumbu rempah pedas manis.",
      "image": "/images/mie-tektek.svg",
      "available": true,
      "soldCount": 24,
      "recipe": [
        {
          "ingId": "ing_mie",
          "gram": 120
        },
        {
          "ingId": "ing_telur",
          "gram": 55
        },
        {
          "ingId": "ing_bumbu",
          "gram": 25
        }
      ],
      "stockMode": "ETALASE_BATCH"
    },
    {
      "id": "mkn_4",
      "name": "Mix Platter Mahasiswa",
      "category": "Makanan",
      "price": 15000,
      "cupCost": 0,
      "badge": "Snack Ramean",
      "desc": "Kentang goreng crispy, sosis bakar, nugget, dan saus sambal.",
      "image": "/images/mix-platter.svg",
      "available": true,
      "soldCount": 29,
      "recipe": [
        {
          "ingId": "ing_snack",
          "gram": 180
        },
        {
          "ingId": "ing_bumbu",
          "gram": 20
        }
      ],
      "stockMode": "ETALASE_BATCH"
    },
    {
      "id": "mkn_5",
      "name": "Sate Ayam Maranggi",
      "category": "Makanan",
      "price": 2500,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Sate ayam maranggi bumbu ketumbar gula merah (harga per tusuk).",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 25
        },
        {
          "ingId": "ing_bumbu",
          "gram": 10
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_6",
      "name": "Ayam Boiler Bakar",
      "category": "Makanan",
      "price": 12000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Ayam broiler bakar bumbu rempah kecap khas Dapoer Katendjo.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 125
        },
        {
          "ingId": "ing_bumbu",
          "gram": 35
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_7",
      "name": "Ayam Boiler Goreng",
      "category": "Makanan",
      "price": 10000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Ayam broiler goreng ungkep bumbu kuning gurih renyah.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 125
        },
        {
          "ingId": "ing_bumbu",
          "gram": 25
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_8",
      "name": "Pepes Ayam",
      "category": "Makanan",
      "price": 12500,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Pepes ayam kukus daun pisang dengan kemangi dan bumbu rempah.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 125
        },
        {
          "ingId": "ing_bumbu",
          "gram": 40
        },
        {
          "ingId": "sy069",
          "gram": 20
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_9",
      "name": "Ayam Pejantan Bakar",
      "category": "Makanan",
      "price": 22000,
      "cupCost": 0,
      "badge": "Favorit Sunda",
      "desc": "Ayam pejantan bakar bumbu bakar manis gurih khas Sunda.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 175
        },
        {
          "ingId": "ing_bumbu",
          "gram": 45
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_10",
      "name": "Ayam Pejantan Goreng",
      "category": "Makanan",
      "price": 20000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Ayam pejantan goreng gurih empuk dengan bumbu rempah tradisional.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 175
        },
        {
          "ingId": "ing_bumbu",
          "gram": 35
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_11",
      "name": "Pepes Ikan",
      "category": "Makanan",
      "price": 17500,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Pepes ikan mas/nila bumbu kuning, kemangi, sereh, dan daun salam.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 160
        },
        {
          "ingId": "ing_bumbu",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_12",
      "name": "Ikan Goreng Nila",
      "category": "Makanan",
      "price": 15000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Ikan nila goreng garing dengan sambal dan lalapan.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 150
        },
        {
          "ingId": "ing_bumbu",
          "gram": 30
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_13",
      "name": "Impun Goreng",
      "category": "Makanan",
      "price": 15000,
      "cupCost": 0,
      "badge": "Khas Garut",
      "desc": "Impun goreng crispy gurih khas Garut.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 130
        },
        {
          "ingId": "ing_bumbu",
          "gram": 30
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_14",
      "name": "Ikan Nila Bakar",
      "category": "Makanan",
      "price": 20000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Ikan nila bakar kecap mentega dengan perasan jeruk nipis.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 160
        },
        {
          "ingId": "ing_bumbu",
          "gram": 45
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_15",
      "name": "Ikan Nila Bumbu Kuning",
      "category": "Makanan",
      "price": 16000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Ikan nila kuah bumbu kuning kunyit, serai, dan daun salam.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 150
        },
        {
          "ingId": "ing_bumbu",
          "gram": 40
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_16",
      "name": "Ikan Nila Semur",
      "category": "Makanan",
      "price": 16000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Ikan nila masak semur kecap manis rempah.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 150
        },
        {
          "ingId": "ing_bumbu",
          "gram": 40
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_17",
      "name": "Sop Buntut",
      "category": "Makanan",
      "price": 30000,
      "cupCost": 0,
      "badge": "Spesial",
      "desc": "Sop buntut sapi kuah bening rempah dengan wortel dan daun bawang.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 220
        },
        {
          "ingId": "ing_bumbu",
          "gram": 60
        },
        {
          "ingId": "sy069",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_18",
      "name": "Soto Sapi",
      "category": "Makanan",
      "price": 17000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Soto daging sapi kuah gurih dengan kentang, tomat, dan emping.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 140
        },
        {
          "ingId": "ing_bumbu",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_19",
      "name": "Soto Ayam",
      "category": "Makanan",
      "price": 12000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Soto ayam suwir dengan bihun, tomat, dan kuah rempah hangat.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 100
        },
        {
          "ingId": "ing_bumbu",
          "gram": 35
        },
        {
          "ingId": "ing_mie",
          "gram": 30
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_20",
      "name": "Empal Gentong",
      "category": "Makanan",
      "price": 20000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Empal gentong daging sapi kuah santan rempah khas Cirebon-Sunda.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 170
        },
        {
          "ingId": "ing_bumbu",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_21",
      "name": "Sayur Sop Ayam",
      "category": "Makanan",
      "price": 10000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Sayur sop ayam segar dengan wortel, kentang, kol, dan seledri.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 80
        },
        {
          "ingId": "sy069",
          "gram": 80
        },
        {
          "ingId": "ing_bumbu",
          "gram": 25
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_22",
      "name": "Sayur Lodeh",
      "category": "Makanan",
      "price": 8000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Sayur lodeh santan labu siam, kacang panjang, jagung, dan tempe.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "sy069",
          "gram": 120
        },
        {
          "ingId": "ing_bumbu",
          "gram": 40
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_23",
      "name": "Gepuk",
      "category": "Makanan",
      "price": 23000,
      "cupCost": 0,
      "badge": "Favorit Sunda",
      "desc": "Empal gepuk daging sapi empuk manis gurih dengan serundeng.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 180
        },
        {
          "ingId": "ing_bumbu",
          "gram": 55
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_24",
      "name": "Babat Goreng",
      "category": "Makanan",
      "price": 13000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Babat sapi ungkep rempah goreng gurih.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 120
        },
        {
          "ingId": "ing_bumbu",
          "gram": 35
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_25",
      "name": "Tambusu Goreng",
      "category": "Makanan",
      "price": 13000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Tambusu sapi ungkep rempah gula merah goreng.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 120
        },
        {
          "ingId": "ing_bumbu",
          "gram": 35
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_26",
      "name": "Mendoan",
      "category": "Makanan",
      "price": 3000,
      "cupCost": 0,
      "badge": "Gorengan",
      "desc": "Tempe mendoan hangat dibalut adonan tepung daun bawang.",
      "image": "/images/tahu-lada-garam.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ds_tahu_mix",
          "gram": 25
        },
        {
          "ingId": "ing_bumbu",
          "gram": 10
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_27",
      "name": "Tahu / Tempe Goreng",
      "category": "Makanan",
      "price": 2000,
      "cupCost": 0,
      "badge": "Gorengan",
      "desc": "Tahu atau tempe goreng gurih pelengkap lauk Sundaan.",
      "image": "/images/tahu-lada-garam.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ds_tahu_mix",
          "gram": 20
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_28",
      "name": "Perkedel Jagung / Kentang",
      "category": "Makanan",
      "price": 3000,
      "cupCost": 0,
      "badge": "Gorengan",
      "desc": "Perkedel kentang atau bakwan jagung goreng hangat.",
      "image": "/images/tahu-lada-garam.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_snack",
          "gram": 25
        },
        {
          "ingId": "ing_bumbu",
          "gram": 15
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_29",
      "name": "Telur Kriuk",
      "category": "Makanan",
      "price": 6000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Telur dadar crispy renyah dengan irisan daun bawang & cabai.",
      "image": "/images/nasi-goreng.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_telur",
          "gram": 70
        },
        {
          "ingId": "ing_bumbu",
          "gram": 15
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_30",
      "name": "Telur Balado",
      "category": "Makanan",
      "price": 6000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Telur rebus goreng dengan bumbu sambal balado merah.",
      "image": "/images/nasi-goreng.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_telur",
          "gram": 70
        },
        {
          "ingId": "ing_bumbu",
          "gram": 20
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_31",
      "name": "Tumis Waluh",
      "category": "Makanan",
      "price": 6000,
      "cupCost": 0,
      "badge": "Cahtumis",
      "desc": "Tumis labu siam segar bumbu bawang merah putih.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "sy069",
          "gram": 100
        },
        {
          "ingId": "ing_bumbu",
          "gram": 30
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_32",
      "name": "Terong Balado",
      "category": "Makanan",
      "price": 6000,
      "cupCost": 0,
      "badge": "Cahtumis",
      "desc": "Terong ungu goreng dengan sambal balado pedas gurih.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "sy069",
          "gram": 100
        },
        {
          "ingId": "ing_bumbu",
          "gram": 35
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_33",
      "name": "Kiciwis",
      "category": "Makanan",
      "price": 6000,
      "cupCost": 0,
      "badge": "Cahtumis",
      "desc": "Tumis kiciwis khas Sunda dengan kencur dan terasi.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "sy069",
          "gram": 100
        },
        {
          "ingId": "ing_bumbu",
          "gram": 25
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_34",
      "name": "Tumis Toge Tahu",
      "category": "Makanan",
      "price": 6000,
      "cupCost": 0,
      "badge": "Cahtumis",
      "desc": "Tumis toge segar dan tahu putih bumbu saus tiram.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "sy069",
          "gram": 80
        },
        {
          "ingId": "ds_tahu_mix",
          "gram": 35
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_35",
      "name": "Usus Ayam Bumbu Kuning",
      "category": "Makanan",
      "price": 10000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Usus ayam masak bumbu kuning kemangi gurih.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 90
        },
        {
          "ingId": "ing_bumbu",
          "gram": 35
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_36",
      "name": "Gudeg",
      "category": "Makanan",
      "price": 8000,
      "cupCost": 0,
      "badge": "Cahtumis",
      "desc": "Gudeg nangka muda manis gurih dengan santan dan gula merah.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "sy069",
          "gram": 120
        },
        {
          "ingId": "ing_bumbu",
          "gram": 40
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_37",
      "name": "Telur Gudeg",
      "category": "Makanan",
      "price": 6000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Telur pindang gudeg manis gurih.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_telur",
          "gram": 65
        },
        {
          "ingId": "ing_bumbu",
          "gram": 25
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_38",
      "name": "Sambel Goreng Kentang",
      "category": "Makanan",
      "price": 8000,
      "cupCost": 0,
      "badge": "Cahtumis",
      "desc": "Kentang dadu sambal goreng balado gurih pedas.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_snack",
          "gram": 80
        },
        {
          "ingId": "ing_bumbu",
          "gram": 30
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_39",
      "name": "Sambel Goreng Tempe",
      "category": "Makanan",
      "price": 6000,
      "cupCost": 0,
      "badge": "Cahtumis",
      "desc": "Tempe orek sambal goreng manis pedas dengan kacang.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ds_tahu_mix",
          "gram": 45
        },
        {
          "ingId": "ing_bumbu",
          "gram": 25
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_40",
      "name": "Tumis Paria",
      "category": "Makanan",
      "price": 6000,
      "cupCost": 0,
      "badge": "Cahtumis",
      "desc": "Tumis paria bumbu bawang dan kunyit sedap.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "sy069",
          "gram": 100
        },
        {
          "ingId": "ing_bumbu",
          "gram": 25
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_41",
      "name": "Karedok Campur",
      "category": "Makanan",
      "price": 14000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Karedok sayuran segar siram bumbu kacang kencur.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "sy088",
          "gram": 120
        },
        {
          "ingId": "ing_bumbu",
          "gram": 60
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_42",
      "name": "Karedok Leunca",
      "category": "Makanan",
      "price": 14000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Karedok leunca segar ulek bumbu kacang kencur terasi.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "sy069",
          "gram": 100
        },
        {
          "ingId": "ing_bumbu",
          "gram": 60
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_43",
      "name": "Pencok Kacang Panjang",
      "category": "Makanan",
      "price": 14000,
      "cupCost": 0,
      "badge": "Sundaan",
      "desc": "Pencok kacang panjang mentah ulek kencur kemangi.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "sy069",
          "gram": 100
        },
        {
          "ingId": "ing_bumbu",
          "gram": 55
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_44",
      "name": "Cah Kangkung",
      "category": "Makanan",
      "price": 14000,
      "cupCost": 0,
      "badge": "Cahtumis",
      "desc": "Cah kangkung bawang putih saus tiram.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "sy069",
          "gram": 150
        },
        {
          "ingId": "ing_bumbu",
          "gram": 40
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_45",
      "name": "Jukut Goreng",
      "category": "Makanan",
      "price": 5000,
      "cupCost": 0,
      "badge": "Pelengkap",
      "desc": "Selada air goreng crispy gurih tabur oregano.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "sy069",
          "gram": 80
        },
        {
          "ingId": "ing_bumbu",
          "gram": 20
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_46",
      "name": "Kol Goreng",
      "category": "Makanan",
      "price": 5000,
      "cupCost": 0,
      "badge": "Pelengkap",
      "desc": "Kol goreng manis gurih pelengkap ayam dan ikan.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "sy069",
          "gram": 80
        },
        {
          "ingId": "ing_bumbu",
          "gram": 15
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_47",
      "name": "Nasi Putih",
      "category": "Makanan",
      "price": 5000,
      "cupCost": 0,
      "badge": "Pokok",
      "desc": "Nasi putih hangat pulen beras pandan wangi.",
      "image": "/images/nasi-goreng.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_beras",
          "gram": 150
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "des_10",
      "name": "Kentang Goreng",
      "category": "Dessert",
      "price": 15000,
      "cupCost": 0,
      "badge": "Light Meals",
      "desc": "Kentang yang diiris panjang dan digoreng disajikan dengan saus.",
      "image": "/images/mix-platter.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_snack",
          "gram": 150
        },
        {
          "ingId": "ing_bumbu",
          "gram": 25
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "des_11",
      "name": "Cemilan Katenjo",
      "category": "Dessert",
      "price": 23000,
      "cupCost": 0,
      "badge": "Sharing",
      "desc": "Kentang goreng, sosis, dan chicken popcorn dengan taburan oregano, saus & mayonaise.",
      "image": "/images/mix-platter.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_snack",
          "gram": 180
        },
        {
          "ingId": "ing_ayam",
          "gram": 60
        },
        {
          "ingId": "ing_bumbu",
          "gram": 30
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "des_12",
      "name": "Risoles",
      "category": "Dessert",
      "price": 12000,
      "cupCost": 0,
      "badge": "Light Meals",
      "desc": "Risoles isi gurih renyah disajikan hangat dengan cabai rawit.",
      "image": "/images/tahu-lada-garam.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_snack",
          "gram": 120
        },
        {
          "ingId": "ing_bumbu",
          "gram": 20
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "des_13",
      "name": "Tahu Walik / Somay",
      "category": "Dessert",
      "price": 15000,
      "cupCost": 0,
      "badge": "Light Meals",
      "desc": "Tahu walik crispy dan siomay ayam gurih dengan saus cocol.",
      "image": "/images/tahu-lada-garam.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ds_tahu_mix",
          "gram": 90
        },
        {
          "ingId": "ing_bumbu",
          "gram": 25
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_48",
      "name": "Mie Goreng Seafood",
      "category": "Makanan",
      "price": 25000,
      "cupCost": 0,
      "badge": "A La Carte",
      "desc": "Mie goreng bumbu khas Dapoer Katendjo dilengkapi potongan cumi dan udang.",
      "image": "/images/mie-goreng.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_mie",
          "gram": 120
        },
        {
          "ingId": "ing_ayam",
          "gram": 80
        },
        {
          "ingId": "ing_bumbu",
          "gram": 45
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_49",
      "name": "Mie Goreng Katenjo",
      "category": "Makanan",
      "price": 21000,
      "cupCost": 0,
      "badge": "A La Carte",
      "desc": "Mie goreng spesial disajikan dengan bumbu khas Dapoer Katendjo, telur, bakso & sosis.",
      "image": "/images/mie-goreng.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_mie",
          "gram": 120
        },
        {
          "ingId": "ing_telur",
          "gram": 65
        },
        {
          "ingId": "ing_snack",
          "gram": 45
        },
        {
          "ingId": "ing_bumbu",
          "gram": 35
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_50",
      "name": "Nasi Goreng Seafood",
      "category": "Makanan",
      "price": 25000,
      "cupCost": 0,
      "badge": "A La Carte",
      "desc": "Nasi goreng dengan topping seafood cumi udang dan bumbu khas Dapoer Katendjo.",
      "image": "/images/nasi-goreng.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_beras",
          "gram": 150
        },
        {
          "ingId": "ing_ayam",
          "gram": 80
        },
        {
          "ingId": "ing_telur",
          "gram": 65
        },
        {
          "ingId": "ing_bumbu",
          "gram": 40
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_51",
      "name": "Nasi Goreng Katenjo",
      "category": "Makanan",
      "price": 21000,
      "cupCost": 0,
      "badge": "Best Seller",
      "desc": "Nasi goreng oriental pedas dengan telur, sosis, bakso, dan potongan ayam.",
      "image": "/images/nasi-goreng.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_beras",
          "gram": 150
        },
        {
          "ingId": "ing_telur",
          "gram": 65
        },
        {
          "ingId": "ing_snack",
          "gram": 45
        },
        {
          "ingId": "ing_bumbu",
          "gram": 40
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_52",
      "name": "Nasi Goreng Katempo",
      "category": "Makanan",
      "price": 25000,
      "cupCost": 0,
      "badge": "A La Carte",
      "desc": "Nasi goreng dengan topping telur mata sapi dan bumbu creamy khas Dapoer Katendjo.",
      "image": "/images/nasi-goreng.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_beras",
          "gram": 150
        },
        {
          "ingId": "ing_telur",
          "gram": 100
        },
        {
          "ingId": "ing_bumbu",
          "gram": 45
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_53",
      "name": "Nasi Goreng Hongkong",
      "category": "Makanan",
      "price": 21000,
      "cupCost": 0,
      "badge": "A La Carte",
      "desc": "Nasi goreng ala Hongkong dengan bumbu gurih khas Dapoer Katendjo.",
      "image": "/images/nasi-goreng.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_beras",
          "gram": 150
        },
        {
          "ingId": "ing_telur",
          "gram": 65
        },
        {
          "ingId": "ing_bumbu",
          "gram": 40
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_54",
      "name": "Nasi Telur Hongkong",
      "category": "Makanan",
      "price": 25000,
      "cupCost": 0,
      "badge": "A La Carte",
      "desc": "Nasi hangat dengan telur lembut, topping udang, dan bumbu khas Dapoer Katendjo.",
      "image": "/images/nasi-goreng.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_beras",
          "gram": 150
        },
        {
          "ingId": "ing_telur",
          "gram": 130
        },
        {
          "ingId": "ing_bumbu",
          "gram": 40
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_55",
      "name": "Nasi Ayam Sambal Mangga",
      "category": "Makanan",
      "price": 23000,
      "cupCost": 0,
      "badge": "Favorit Nugas",
      "desc": "Nasi dengan ayam popcorn, saus mangga ala Thailand, dan jukut goreng.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_beras",
          "gram": 150
        },
        {
          "ingId": "ing_ayam",
          "gram": 110
        },
        {
          "ingId": "ing_bumbu",
          "gram": 40
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_56",
      "name": "Nasi Ayam Saus Tartar",
      "category": "Makanan",
      "price": 23000,
      "cupCost": 0,
      "badge": "A La Carte",
      "desc": "Nasi dengan ayam crispy, saus tartar creamy, dan jukut goreng.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_beras",
          "gram": 150
        },
        {
          "ingId": "ing_ayam",
          "gram": 110
        },
        {
          "ingId": "ing_bumbu",
          "gram": 40
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_57",
      "name": "Nasi Ayam Sambal Matah",
      "category": "Makanan",
      "price": 21000,
      "cupCost": 0,
      "badge": "A La Carte",
      "desc": "Nasi dengan ayam crispy, sambal matah ala Bali, dan jukut goreng.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_beras",
          "gram": 150
        },
        {
          "ingId": "ing_ayam",
          "gram": 110
        },
        {
          "ingId": "ing_bumbu",
          "gram": 35
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_58",
      "name": "Rice Bowl Chicken Katsu",
      "category": "Makanan",
      "price": 18000,
      "cupCost": 0,
      "badge": "Rice Bowl",
      "desc": "Rice bowl ayam katsu renyah dengan nasi hangat dan saus pilihan.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_beras",
          "gram": 140
        },
        {
          "ingId": "ing_ayam",
          "gram": 100
        },
        {
          "ingId": "ing_bumbu",
          "gram": 30
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_59",
      "name": "Rice Bowl Chicken Teriyaki",
      "category": "Makanan",
      "price": 18000,
      "cupCost": 0,
      "badge": "Rice Bowl",
      "desc": "Rice bowl ayam panggang saus teriyaki manis gurih.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_beras",
          "gram": 140
        },
        {
          "ingId": "ing_ayam",
          "gram": 100
        },
        {
          "ingId": "ing_bumbu",
          "gram": 30
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_60",
      "name": "Rice Bowl Tempura",
      "category": "Makanan",
      "price": 20000,
      "cupCost": 0,
      "badge": "Rice Bowl",
      "desc": "Rice bowl tempura renyah dengan nasi hangat dan saus gurih.",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_beras",
          "gram": 140
        },
        {
          "ingId": "ing_snack",
          "gram": 100
        },
        {
          "ingId": "ing_bumbu",
          "gram": 30
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_61",
      "name": "Sambal Terasi Ulek",
      "category": "Makanan",
      "price": 15000,
      "cupCost": 0,
      "badge": "Aneka Sambal",
      "desc": "Sambal terasi ulek dadakan gula merah & tomat segar (HPP Rp 4.870).",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_bumbu",
          "gram": 120
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_62",
      "name": "Sambal Goreng",
      "category": "Makanan",
      "price": 11000,
      "cupCost": 0,
      "badge": "Aneka Sambal",
      "desc": "Sambal goreng sereh daun jeruk khas Sunda (HPP Rp 5.560).",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_bumbu",
          "gram": 135
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_63",
      "name": "Sambal Hejo",
      "category": "Makanan",
      "price": 14000,
      "cupCost": 0,
      "badge": "Aneka Sambal",
      "desc": "Sambal cabai hijau kemangi & tomat hijau segar (HPP Rp 2.980).",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_bumbu",
          "gram": 75
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_64",
      "name": "Sambal Oncom",
      "category": "Makanan",
      "price": 8000,
      "cupCost": 0,
      "badge": "Aneka Sambal",
      "desc": "Sambal oncom kencur kemangi khas Sunda (HPP Rp 3.920).",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_bumbu",
          "gram": 95
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_65",
      "name": "Nasi Kuning",
      "category": "Makanan",
      "price": 7000,
      "cupCost": 0,
      "badge": "Aneka Nasi",
      "desc": "Nasi kuning gurih santan rempah daun salam & sereh (HPP Rp 1.871).",
      "image": "/images/nasi-goreng.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_beras",
          "gram": 100
        },
        {
          "ingId": "ing_bumbu",
          "gram": 12
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_66",
      "name": "Nasi Liwet",
      "category": "Makanan",
      "price": 7000,
      "cupCost": 0,
      "badge": "Aneka Nasi",
      "desc": "Nasi liwet teri Medan, cabai bendot, salam & sereh (HPP Rp 1.884).",
      "image": "/images/nasi-goreng.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_beras",
          "gram": 100
        },
        {
          "ingId": "ing_bumbu",
          "gram": 12
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_67",
      "name": "Nasi Uduk",
      "category": "Makanan",
      "price": 7000,
      "cupCost": 0,
      "badge": "Aneka Nasi",
      "desc": "Nasi uduk gurih santan kelapa parut & rempah (HPP Rp 1.818).",
      "image": "/images/nasi-goreng.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_beras",
          "gram": 100
        },
        {
          "ingId": "ing_bumbu",
          "gram": 10
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_68",
      "name": "Pepes Tahu",
      "category": "Makanan",
      "price": 2000,
      "cupCost": 0,
      "badge": "Aneka Pepes",
      "desc": "Pepes tahu kemangi kukus daun pisang (HPP Rp 937).",
      "image": "/images/tahu-lada-garam.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ds_tahu_mix",
          "gram": 20
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_69",
      "name": "Lele Pecel",
      "category": "Makanan",
      "price": 12000,
      "cupCost": 0,
      "badge": "Olahan Ikan",
      "desc": "Lele goreng garing dengan sambal pecel jeruk nipis (HPP Rp 7.093).",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 130
        },
        {
          "ingId": "ing_bumbu",
          "gram": 40
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_70",
      "name": "Belut Goreng",
      "category": "Makanan",
      "price": 18000,
      "cupCost": 0,
      "badge": "Olahan Ikan",
      "desc": "Belut goreng bumbu kunyit gurih renyah (HPP Rp 10.364).",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 180
        },
        {
          "ingId": "ing_bumbu",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_71",
      "name": "Cumi Balakutak",
      "category": "Makanan",
      "price": 12000,
      "cupCost": 0,
      "badge": "Olahan Ikan",
      "desc": "Cumi balakutak bumbu hitam pedas gurih (HPP Rp 6.850).",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 125
        },
        {
          "ingId": "ing_bumbu",
          "gram": 45
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_72",
      "name": "Udang Asam Manis",
      "category": "Makanan",
      "price": 14000,
      "cupCost": 0,
      "badge": "Olahan Ikan",
      "desc": "Udang windu masak saus asam manis bawang bombay (HPP Rp 7.181).",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 140
        },
        {
          "ingId": "ing_bumbu",
          "gram": 45
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_73",
      "name": "Pindang Ikan Tsunami",
      "category": "Makanan",
      "price": 13000,
      "cupCost": 0,
      "badge": "Olahan Ikan",
      "desc": "Ikan tongkol pedas dengan pete & cabai rawit (HPP Rp 6.473).",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 125
        },
        {
          "ingId": "ing_bumbu",
          "gram": 40
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_74",
      "name": "Rendang Sapi",
      "category": "Makanan",
      "price": 25000,
      "cupCost": 0,
      "badge": "Olahan Daging",
      "desc": "Rendang daging sapi gandik empuk bumbu rempah komplit (HPP Rp 14.714).",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 240
        },
        {
          "ingId": "ing_bumbu",
          "gram": 80
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_75",
      "name": "Sambal Goreng Daging",
      "category": "Makanan",
      "price": 24000,
      "cupCost": 0,
      "badge": "Olahan Daging",
      "desc": "Daging sapi masak sambal goreng kelapa parut & cabai merah (HPP Rp 14.272).",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 230
        },
        {
          "ingId": "ing_bumbu",
          "gram": 75
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_76",
      "name": "Paru Goreng",
      "category": "Makanan",
      "price": 15000,
      "cupCost": 0,
      "badge": "Olahan Daging",
      "desc": "Paru sapi ungkep ketumbar asam jawa goreng gurih (HPP Rp 7.225).",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 140
        },
        {
          "ingId": "ing_bumbu",
          "gram": 45
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_77",
      "name": "Sop Iga",
      "category": "Makanan",
      "price": 33000,
      "cupCost": 0,
      "badge": "Aneka Sop",
      "desc": "Sop iga sapi kuah kapulaga, bunga lawang & jeruk purut (HPP Rp 15.785).",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 250
        },
        {
          "ingId": "ing_bumbu",
          "gram": 80
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_78",
      "name": "Sayur Asem",
      "category": "Makanan",
      "price": 5000,
      "cupCost": 0,
      "badge": "Aneka Sop",
      "desc": "Sayur asem segar jagung manis & labu siam khas Sunda (HPP Rp 1.286).",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "sy069",
          "gram": 80
        },
        {
          "ingId": "ing_bumbu",
          "gram": 16
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_79",
      "name": "Bakwan Jagung",
      "category": "Makanan",
      "price": 3000,
      "cupCost": 0,
      "badge": "Gorengan",
      "desc": "Bakwan jagung manis renyah daun bawang (HPP Rp 1.381).",
      "image": "/images/tahu-lada-garam.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_snack",
          "gram": 25
        },
        {
          "ingId": "ing_bumbu",
          "gram": 10
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_80",
      "name": "Bakwan Sayur (Bala-Bala)",
      "category": "Makanan",
      "price": 3000,
      "cupCost": 0,
      "badge": "Gorengan",
      "desc": "Bala-bala sayuran wortel & kol goreng hangat (HPP Rp 979).",
      "image": "/images/tahu-lada-garam.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "sy069",
          "gram": 60
        },
        {
          "ingId": "ing_bumbu",
          "gram": 12
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_81",
      "name": "Sate Maranggi Sapi",
      "category": "Makanan",
      "price": 3800,
      "cupCost": 0,
      "badge": "Sate",
      "desc": "Sate daging sapi khas maranggi bumbu ketumbar gula merah (HPP Rp 1.523).",
      "image": "/images/ayam-bakar.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_ayam",
          "gram": 30
        },
        {
          "ingId": "ing_bumbu",
          "gram": 10
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_82",
      "name": "Spaghetti Carbonara",
      "category": "Makanan",
      "price": 23000,
      "cupCost": 0,
      "badge": "Pasta",
      "desc": "Spaghetti creamy dengan smoked beef, susu UHT & bawang bombay (HPP Rp 8.804).",
      "image": "/images/mie-goreng.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_mie",
          "gram": 120
        },
        {
          "ingId": "ing_snack",
          "gram": 80
        },
        {
          "ingId": "ing_bumbu",
          "gram": 40
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_83",
      "name": "Spaghetti Aglio e Olio",
      "category": "Makanan",
      "price": 23000,
      "cupCost": 0,
      "badge": "Pasta",
      "desc": "Spaghetti olive oil bawang putih, sosis & taburan keju cheddar (HPP Rp 8.748).",
      "image": "/images/mie-goreng.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_mie",
          "gram": 120
        },
        {
          "ingId": "ing_snack",
          "gram": 70
        },
        {
          "ingId": "dr004",
          "gram": 20
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_84",
      "name": "Mie Indomie Polos",
      "category": "Makanan",
      "price": 9000,
      "cupCost": 0,
      "badge": "Warmindo",
      "desc": "Indomie rebus/goreng hangat dengan sawi hijau segar (HPP Rp 4.250).",
      "image": "/images/mie-goreng.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_mie",
          "gram": 90
        },
        {
          "ingId": "sy069",
          "gram": 50
        },
        {
          "ingId": "ing_bumbu",
          "gram": 25
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_85",
      "name": "Mie Indomie Telor",
      "category": "Makanan",
      "price": 13000,
      "cupCost": 0,
      "badge": "Warmindo",
      "desc": "Indomie rebus/goreng dengan telur ayam & sawi hijau (HPP Rp 6.230).",
      "image": "/images/mie-goreng.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_mie",
          "gram": 90
        },
        {
          "ingId": "ing_telur",
          "gram": 66
        },
        {
          "ingId": "sy069",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "mkn_86",
      "name": "Mie Indomie Double Telor",
      "category": "Makanan",
      "price": 19000,
      "cupCost": 0,
      "badge": "Warmindo",
      "desc": "Indomie porsi double dengan telur ayam & sawi hijau (HPP Rp 9.730).",
      "image": "/images/mie-goreng.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "ing_mie",
          "gram": 180
        },
        {
          "ingId": "ing_telur",
          "gram": 66
        },
        {
          "ingId": "sy069",
          "gram": 50
        }
      ],
      "stockMode": "DIRECT_BOM"
    },
    {
      "id": "des_14",
      "name": "Panna Cotta Strawberry",
      "category": "Dessert",
      "price": 14000,
      "cupCost": 0,
      "badge": "Dessert",
      "desc": "Panna cotta susu vanilla lembut dengan selai strawberry & crumble (HPP Rp 4.320).",
      "image": "/images/pisang-goreng.svg",
      "available": true,
      "soldCount": 0,
      "recipe": [
        {
          "ingId": "dr010",
          "gram": 100
        },
        {
          "ingId": "ba014",
          "gram": 25
        }
      ],
      "stockMode": "DIRECT_BOM"
    }
  ],
  "etalase": [
    {
      "menuId": "des_7",
      "menuName": "Pisang Goreng Katenjo",
      "category": "Dessert",
      "cookedQty": 15,
      "soldQty": 9,
      "wasteQty": 0,
      "unitCostHPP": 5488,
      "totalCookedCost": 82317.75,
      "totalSoldCost": 49390.65,
      "totalWasteCost": 0,
      "lastCookedAt": "Hari ini, 09:00"
    },
    {
      "menuId": "des_8",
      "menuName": "Tahu Lada Garam",
      "category": "Dessert",
      "cookedQty": 12,
      "soldQty": 8,
      "wasteQty": 0,
      "unitCostHPP": 3285,
      "totalCookedCost": 39421.2,
      "totalSoldCost": 26280.8,
      "totalWasteCost": 0,
      "lastCookedAt": "Hari ini, 09:00"
    },
    {
      "menuId": "mkn_1",
      "menuName": "Paket Ayam Bakar Katendjo",
      "category": "Makanan",
      "cookedQty": 25,
      "soldQty": 17,
      "wasteQty": 0,
      "unitCostHPP": 10480,
      "totalCookedCost": 262000,
      "totalSoldCost": 178160,
      "totalWasteCost": 0,
      "lastCookedAt": "Hari ini, 09:00"
    },
    {
      "menuId": "mkn_2",
      "menuName": "Nasi Goreng Spesial Sate",
      "category": "Makanan",
      "cookedQty": 21,
      "soldQty": 15,
      "wasteQty": 0,
      "unitCostHPP": 7480,
      "totalCookedCost": 157080,
      "totalSoldCost": 112200,
      "totalWasteCost": 0,
      "lastCookedAt": "Hari ini, 09:00"
    },
    {
      "menuId": "mkn_3",
      "menuName": "Mie Tek-Tek Goreng Katendjo",
      "category": "Makanan",
      "cookedQty": 15,
      "soldQty": 10,
      "wasteQty": 0,
      "unitCostHPP": 6140,
      "totalCookedCost": 92100,
      "totalSoldCost": 61400,
      "totalWasteCost": 0,
      "lastCookedAt": "Hari ini, 09:00"
    },
    {
      "menuId": "mkn_4",
      "menuName": "Mix Platter Mahasiswa",
      "category": "Makanan",
      "cookedQty": 6,
      "soldQty": 0,
      "wasteQty": 0,
      "unitCostHPP": 8000,
      "totalCookedCost": 48000,
      "totalSoldCost": 0,
      "totalWasteCost": 0,
      "lastCookedAt": "Hari ini, 09:00"
    }
  ],
  "promos": [
    {
      "code": "MAHASISWA20",
      "bannerImage": "/images/promo-ayam-madu.jpg",
      "title": "Diskon Mahasiswa & Pelajar 20%",
      "subtitle": "Khusus area nugas Lt. 2 & pemegang kartu pelajar/KTM (min. Rp 20.000).",
      "type": "PERCENT",
      "value": 20,
      "minSpend": 20000,
      "usageCount": 28,
      "totalDiscountGiven": 134800,
      "active": true,
      "targetSegment": "Pelajar & Mahasiswa"
    },
    {
      "code": "NUGASHEMAT",
      "bannerImage": "/images/promo-mix-platter.jpg",
      "title": "Potongan Nugas Hemat Rp 5.000",
      "subtitle": "Potongan langsung Rp 5.000 minimal jajan Rp 25.000.",
      "type": "FIXED",
      "value": 5000,
      "minSpend": 25000,
      "usageCount": 16,
      "totalDiscountGiven": 53000,
      "active": true,
      "targetSegment": "Komunitas & Umum"
    }
  ],
  "orders": [
    {
      "id": "#ORD-206",
      "time": "Hari ini, 14:25",
      "createdAt": "2026-10-15T14:25:00",
      "period": "today",
      "channel": "Mobile Self-Order",
      "customer": "Anissya Putri",
      "customerId": "cust_1",
      "table": "Meja 05 (Lt. 2 Area Nugas)",
      "items": [
        {
          "menuId": "cof_8",
          "name": "Kopi Susu Gula Aren",
          "qty": 2,
          "price": 21000
        },
        {
          "menuId": "des_7",
          "name": "Pisang Goreng Katenjo",
          "qty": 1,
          "price": 17000
        }
      ],
      "subtotal": 59000,
      "discount": 11800,
      "total": 47200,
      "promoCode": "MAHASISWA20",
      "payment": "QRIS (Di Kasir)",
      "status": "Baru",
      "notes": "Es kopi aren normal ice"
    },
    {
      "id": "#ORD-205",
      "time": "Hari ini, 13:50",
      "createdAt": "2026-10-15T13:50:00",
      "period": "today",
      "channel": "POS Walk-in",
      "customer": "Raka & Komunitas UNIGA",
      "customerId": "cust_2",
      "table": "Meja 09 (Semi-Outdoor)",
      "items": [
        {
          "menuId": "mck_1",
          "name": "Redpresso",
          "qty": 2,
          "price": 21000
        },
        {
          "menuId": "jui_1",
          "name": "Mangga Juice",
          "qty": 2,
          "price": 15000
        },
        {
          "menuId": "mkn_1",
          "name": "Paket Ayam Bakar Katendjo",
          "qty": 2,
          "price": 18000
        }
      ],
      "subtotal": 108000,
      "discount": 0,
      "total": 108000,
      "promoCode": "NONE",
      "payment": "Tunai / Cash",
      "status": "Diproses",
      "notes": "Sambal ayam bakar dipisah"
    },
    {
      "id": "#ORD-204",
      "time": "Hari ini, 11:15",
      "createdAt": "2026-10-15T11:15:00",
      "period": "today",
      "channel": "Mobile Self-Order",
      "customer": "Siti Rahmawati",
      "customerId": "cust_3",
      "table": "Meja 05 (Lt. 2 Area Nugas)",
      "items": [
        {
          "menuId": "mlk_1",
          "name": "Matcha Latte",
          "qty": 2,
          "price": 17000
        },
        {
          "menuId": "des_3",
          "name": "Brownies Ice Cream",
          "qty": 1,
          "price": 20000
        }
      ],
      "subtotal": 54000,
      "discount": 5000,
      "total": 49000,
      "promoCode": "NUGASHEMAT",
      "payment": "QRIS (Di Kasir)",
      "status": "Selesai",
      "notes": "Antar ke meja sudut dekat colokan"
    },
    {
      "id": "#ORD-203",
      "time": "Kemarin, 19:40",
      "createdAt": "2026-10-14T19:40:00",
      "period": "week",
      "channel": "POS Walk-in",
      "customer": "Rekap Penjualan Beverage & Dessert (Minggu Ini)",
      "customerId": "cust_4",
      "table": "Meja 01 (Lt. 1 Indoor)",
      "items": [
        {
          "menuId": "cof_6",
          "name": "Americano",
          "qty": 15,
          "price": 14000
        },
        {
          "menuId": "cof_5",
          "name": "Kopi Susu Classic",
          "qty": 10,
          "price": 19000
        },
        {
          "menuId": "jui_1",
          "name": "Mangga Juice",
          "qty": 24,
          "price": 15000
        },
        {
          "menuId": "jui_2",
          "name": "Strawberry Juice Fresh",
          "qty": 18,
          "price": 15000
        },
        {
          "menuId": "tea_1",
          "name": "Es Teh Manis",
          "qty": 20,
          "price": 8000
        }
      ],
      "subtotal": 1190000,
      "discount": 40000,
      "total": 1150000,
      "promoCode": "MAHASISWA20",
      "payment": "QRIS (Di Kasir)",
      "status": "Selesai",
      "notes": "Rekap mingguan terverifikasi kasir"
    },
    {
      "id": "#ORD-202",
      "time": "Periode 15 Okt",
      "createdAt": "2026-10-15T22:00:00",
      "period": "month",
      "channel": "POS Walk-in",
      "customer": "Rekap 15 Oktober — Juice, Tea & Milk Base",
      "customerId": "cust_2",
      "table": "Rekap Sistem POS",
      "items": [
        {
          "menuId": "jui_1",
          "name": "Mangga Juice",
          "qty": 30,
          "price": 15000
        },
        {
          "menuId": "jui_2",
          "name": "Strawberry Juice Fresh",
          "qty": 25,
          "price": 15000
        },
        {
          "menuId": "jui_3",
          "name": "Es Jeruk Peras",
          "qty": 40,
          "price": 11000
        },
        {
          "menuId": "jui_4",
          "name": "Guava Juice",
          "qty": 33,
          "price": 13000
        },
        {
          "menuId": "jui_5",
          "name": "Melon Juice",
          "qty": 33,
          "price": 12000
        },
        {
          "menuId": "jui_6",
          "name": "Sirsak Juice",
          "qty": 12,
          "price": 13000
        },
        {
          "menuId": "jui_7",
          "name": "Dragon Fruits Juice",
          "qty": 10,
          "price": 13000
        },
        {
          "menuId": "jui_8",
          "name": "Alpukat Juice",
          "qty": 6,
          "price": 18000
        },
        {
          "menuId": "tea_1",
          "name": "Es Teh Manis",
          "qty": 19,
          "price": 8000
        },
        {
          "menuId": "tea_2",
          "name": "Ice Lemon Tea",
          "qty": 11,
          "price": 13000
        },
        {
          "menuId": "tea_3",
          "name": "Lychee Tea",
          "qty": 8,
          "price": 13000
        },
        {
          "menuId": "tea_4",
          "name": "Strawberry Tea",
          "qty": 6,
          "price": 13000
        },
        {
          "menuId": "mlk_1",
          "name": "Matcha Latte",
          "qty": 4,
          "price": 17000
        },
        {
          "menuId": "mlk_3",
          "name": "Chocolate Milk",
          "qty": 3,
          "price": 18000
        },
        {
          "menuId": "mlk_5",
          "name": "Chocoberry",
          "qty": 3,
          "price": 20000
        },
        {
          "menuId": "mlk_7",
          "name": "Milky Strawberry",
          "qty": 4,
          "price": 19000
        },
        {
          "menuId": "mlk_12",
          "name": "Mango Yakult",
          "qty": 3,
          "price": 20000
        }
      ],
      "subtotal": 3383000,
      "discount": 83000,
      "total": 3300000,
      "promoCode": "MAHASISWA20",
      "payment": "Tunai / Cash",
      "status": "Selesai",
      "notes": "Rekapitulasi penjualan 15 Oktober (Bagian 1)"
    },
    {
      "id": "#ORD-201",
      "time": "Periode 15 Okt",
      "createdAt": "2026-10-15T22:10:00",
      "period": "month",
      "channel": "POS Walk-in",
      "customer": "Rekap 15 Oktober — Coffee, Mocktail & Makanan",
      "customerId": "cust_1",
      "table": "Rekap Sistem POS",
      "items": [
        {
          "menuId": "cof_1",
          "name": "V.60 Lokal",
          "qty": 8,
          "price": 23000
        },
        {
          "menuId": "cof_2",
          "name": "Kopi Tubruk",
          "qty": 3,
          "price": 21000
        },
        {
          "menuId": "cof_3",
          "name": "Vietnam Drip",
          "qty": 8,
          "price": 17000
        },
        {
          "menuId": "cof_5",
          "name": "Kopi Susu Classic",
          "qty": 9,
          "price": 19000
        },
        {
          "menuId": "cof_6",
          "name": "Americano",
          "qty": 16,
          "price": 14000
        },
        {
          "menuId": "cof_8",
          "name": "Kopi Susu Gula Aren",
          "qty": 9,
          "price": 21000
        },
        {
          "menuId": "cof_10",
          "name": "Kopsus Karamel",
          "qty": 10,
          "price": 22000
        },
        {
          "menuId": "cof_11",
          "name": "Kopsus Vanilla",
          "qty": 7,
          "price": 22000
        },
        {
          "menuId": "cof_15",
          "name": "Cappuccino",
          "qty": 10,
          "price": 15000
        },
        {
          "menuId": "mck_1",
          "name": "Redpresso",
          "qty": 7,
          "price": 21000
        },
        {
          "menuId": "mck_2",
          "name": "Mazagran",
          "qty": 6,
          "price": 21000
        },
        {
          "menuId": "mck_3",
          "name": "Peach Punch",
          "qty": 4,
          "price": 20000
        },
        {
          "menuId": "mck_4",
          "name": "Blue Ocean",
          "qty": 3,
          "price": 23000
        },
        {
          "menuId": "mck_5",
          "name": "Starry Night",
          "qty": 3,
          "price": 25000
        },
        {
          "menuId": "des_7",
          "name": "Pisang Goreng Katenjo",
          "qty": 8,
          "price": 17000
        },
        {
          "menuId": "des_8",
          "name": "Tahu Lada Garam",
          "qty": 8,
          "price": 17000
        },
        {
          "menuId": "mkn_1",
          "name": "Paket Ayam Bakar Katendjo",
          "qty": 15,
          "price": 18000
        },
        {
          "menuId": "mkn_2",
          "name": "Nasi Goreng Spesial Sate",
          "qty": 15,
          "price": 16000
        },
        {
          "menuId": "mkn_3",
          "name": "Mie Tek-Tek Goreng Katendjo",
          "qty": 10,
          "price": 14000
        }
      ],
      "subtotal": 2948000,
      "discount": 48000,
      "total": 2900000,
      "promoCode": "NUGASHEMAT",
      "payment": "QRIS (Di Kasir)",
      "status": "Selesai",
      "notes": "Rekapitulasi penjualan 15 Oktober (Bagian 2)"
    }
  ],
  "ledger": [
    {
      "id": "TRX-206",
      "time": "Hari ini, 14:25",
      "createdAt": "2026-10-15T14:25:00",
      "period": "today",
      "category": "Penjualan Aplikasi",
      "flowGroup": "OPERASIONAL",
      "desc": "Self-Order #ORD-206 · Anissya Putri (MAHASISWA20)",
      "method": "QRIS (Di Kasir)",
      "type": "INCOME",
      "amount": 47200
    },
    {
      "id": "TRX-205",
      "time": "Hari ini, 13:50",
      "createdAt": "2026-10-15T13:50:00",
      "period": "today",
      "category": "Penjualan Offline",
      "flowGroup": "OPERASIONAL",
      "desc": "POS Walk-in #ORD-205 · Raka & Komunitas UNIGA",
      "method": "Tunai / Cash",
      "type": "INCOME",
      "amount": 108000
    },
    {
      "id": "TRX-204",
      "time": "Hari ini, 11:15",
      "createdAt": "2026-10-15T11:15:00",
      "period": "today",
      "category": "Penjualan Aplikasi",
      "flowGroup": "OPERASIONAL",
      "desc": "Self-Order #ORD-204 · Siti Rahmawati (NUGASHEMAT)",
      "method": "QRIS (Di Kasir)",
      "type": "INCOME",
      "amount": 49000
    },
    {
      "id": "TRX-EXP-1",
      "time": "Hari ini, 08:30",
      "createdAt": "2026-10-15T08:30:00",
      "period": "today",
      "category": "Belanja Stok Bahan Baku",
      "flowGroup": "OPERASIONAL",
      "desc": "Restock Pagi BA004 Houseblend 1kg (Tunai)",
      "method": "Tunai / Kas",
      "type": "EXPENSE",
      "amount": 245000
    },
    {
      "id": "TRX-EXP-2",
      "time": "Kemarin, 16:00",
      "createdAt": "2026-10-14T16:00:00",
      "period": "week",
      "category": "Belanja Stok Bahan Baku",
      "flowGroup": "OPERASIONAL",
      "desc": "Restock Buah Mangga BH024 5kg & UHT Diamond DR010 12L",
      "method": "Transfer Bank",
      "type": "EXPENSE",
      "amount": 403000
    },
    {
      "id": "TRX-203",
      "time": "Kemarin, 19:40",
      "createdAt": "2026-10-14T19:40:00",
      "period": "week",
      "category": "Penjualan Offline",
      "flowGroup": "OPERASIONAL",
      "desc": "Rekap Penjualan Beverage Mingguan (#ORD-203)",
      "method": "QRIS (Di Kasir)",
      "type": "INCOME",
      "amount": 1150000
    },
    {
      "id": "TRX-EXP-3",
      "time": "12 Okt, 10:00",
      "createdAt": "2026-10-12T10:00:00",
      "period": "week",
      "category": "Kemasan & Perlengkapan",
      "flowGroup": "OPERASIONAL",
      "desc": "Cup 16oz, Cup Mocktail, Sedotan & Paper Bowl",
      "method": "Tunai / Kas",
      "type": "EXPENSE",
      "amount": 285000
    },
    {
      "id": "TRX-EXP-4",
      "time": "10 Okt, 09:00",
      "createdAt": "2026-10-10T09:00:00",
      "period": "month",
      "category": "Operasional & Utilitas",
      "flowGroup": "OPERASIONAL",
      "desc": "Token Listrik, Gas LPG & Internet Wi-Fi 2 Lantai",
      "method": "Transfer Bank",
      "type": "EXPENSE",
      "amount": 650000
    },
    {
      "id": "TRX-202",
      "time": "Periode 15 Okt",
      "createdAt": "2026-10-15T22:00:00",
      "period": "month",
      "category": "Penjualan Offline",
      "flowGroup": "OPERASIONAL",
      "desc": "Rekap 15 Oktober #ORD-202 (Juice, Tea & Milk Base)",
      "method": "Tunai / Cash",
      "type": "INCOME",
      "amount": 3300000
    },
    {
      "id": "TRX-201",
      "time": "Periode 15 Okt",
      "createdAt": "2026-10-15T22:10:00",
      "period": "month",
      "category": "Penjualan Aplikasi",
      "flowGroup": "OPERASIONAL",
      "desc": "Rekap 15 Oktober #ORD-201 (Coffee, Mocktail & Makanan)",
      "method": "QRIS (Di Kasir)",
      "type": "INCOME",
      "amount": 2900000
    },
    {
      "id": "TRX-EXP-5",
      "time": "05 Okt, 17:00",
      "createdAt": "2026-10-05T17:00:00",
      "period": "month",
      "category": "Gaji & Upah Staf",
      "flowGroup": "OPERASIONAL",
      "desc": "Uang Harian & Insentif Barista, Kasir, Dapur",
      "method": "Transfer Bank",
      "type": "EXPENSE",
      "amount": 1650000
    }
  ],
  "stockLogs": [
    {
      "id": "SL-101",
      "time": "Hari ini, 14:25",
      "type": "OUT",
      "title": "Penjualan #ORD-206 (Anissya Putri)",
      "detail": "Kopi Susu Gula Aren 2x & Pisang Goreng Katenjo 1x"
    },
    {
      "id": "SL-102",
      "time": "Hari ini, 13:50",
      "type": "OUT",
      "title": "Penjualan #ORD-205 (Komunitas UNIGA)",
      "detail": "Redpresso 2x, Mangga Juice 2x, Ayam Bakar 2x"
    },
    {
      "id": "SL-103",
      "time": "Hari ini, 08:30",
      "type": "IN",
      "title": "Restock Pagi BA004 Houseblend",
      "detail": "+1.000 g (1 kg pack @ Rp 245.000) dari Bandung Roastery"
    },
    {
      "id": "SL-104",
      "time": "Kemarin, 16:00",
      "type": "IN",
      "title": "Restock DR010 UHT Diamond & BH024 Mangga",
      "detail": "+12.000 ml Susu UHT (Rp 228.000) & +5.000 g Mangga (Rp 175.000)"
    }
  ],
  "fixedAssets": [
    {
      "id": "ast_1",
      "code": "AST-01",
      "name": "Mesin Kopi Espresso & Grinder",
      "category": "Peralatan Dapur",
      "acquisitionDate": "2026-01-10",
      "cost": 15000000,
      "residualValue": 1500000,
      "usefulLifeYears": 5,
      "method": "STRAIGHT_LINE",
      "monthsDepreciatedBeforePeriod": 10,
      "includeMonthlyDepInPeriod": true
    },
    {
      "id": "ast_2",
      "code": "AST-02",
      "name": "Chiller & Freezer Bahan Baku",
      "category": "Peralatan Dapur",
      "acquisitionDate": "2026-01-10",
      "cost": 10000000,
      "residualValue": 1000000,
      "usefulLifeYears": 5,
      "method": "STRAIGHT_LINE",
      "monthsDepreciatedBeforePeriod": 10,
      "includeMonthlyDepInPeriod": true
    },
    {
      "id": "ast_3",
      "code": "AST-03",
      "name": "Set Kompor & Peralatan Dapur",
      "category": "Peralatan Dapur",
      "acquisitionDate": "2026-01-15",
      "cost": 8400000,
      "residualValue": 600000,
      "usefulLifeYears": 4,
      "method": "STRAIGHT_LINE",
      "monthsDepreciatedBeforePeriod": 10,
      "includeMonthlyDepInPeriod": true
    },
    {
      "id": "ast_4",
      "code": "AST-04",
      "name": "Meja & Kursi 2 Lantai + Outdoor",
      "category": "Furnitur",
      "acquisitionDate": "2026-01-20",
      "cost": 18000000,
      "residualValue": 1800000,
      "usefulLifeYears": 5,
      "method": "STRAIGHT_LINE",
      "monthsDepreciatedBeforePeriod": 10,
      "includeMonthlyDepInPeriod": true
    },
    {
      "id": "ast_5",
      "code": "AST-05",
      "name": "Perangkat POS, Tablet & Printer",
      "category": "Elektronik/Kasir",
      "acquisitionDate": "2026-02-01",
      "cost": 5700000,
      "residualValue": 570000,
      "usefulLifeYears": 3,
      "method": "STRAIGHT_LINE",
      "monthsDepreciatedBeforePeriod": 9,
      "includeMonthlyDepInPeriod": true
    }
  ],
  "customers": [
    {
      "id": "cust_1",
      "name": "Anissya Putri",
      "username": "anissya.putri",
      "pin": "1234",
      "segment": "Pelajar/Mahasiswa",
      "phoneMasked": "0812-****-4410",
      "phoneNormalized": "081200004410",
      "visits": 11,
      "totalSpent": 342000,
      "loyaltyPoints": 171,
      "privacyConsent": true,
      "lastVisit": "Hari ini",
      "welcomeDiscountUsed": true
    },
    {
      "id": "cust_2",
      "name": "Raka & Komunitas UNIGA",
      "username": "raka.uniga",
      "pin": "1234",
      "segment": "Komunitas",
      "phoneMasked": "0857-****-8821",
      "phoneNormalized": "085700008821",
      "visits": 8,
      "totalSpent": 710000,
      "loyaltyPoints": 355,
      "privacyConsent": true,
      "lastVisit": "Hari ini",
      "welcomeDiscountUsed": true
    },
    {
      "id": "cust_3",
      "name": "Siti Rahmawati",
      "username": "siti.rahmawati",
      "pin": "1234",
      "segment": "Pelajar/Mahasiswa",
      "phoneMasked": "0813-****-1904",
      "phoneNormalized": "081300001904",
      "visits": 9,
      "totalSpent": 289000,
      "loyaltyPoints": 144,
      "privacyConsent": true,
      "lastVisit": "Hari ini",
      "welcomeDiscountUsed": true
    },
    {
      "id": "cust_4",
      "name": "Budi Santoso",
      "username": "budi.santoso",
      "pin": "1234",
      "segment": "Umum",
      "phoneMasked": "0821-****-5532",
      "phoneNormalized": "082100005532",
      "visits": 5,
      "totalSpent": 195000,
      "loyaltyPoints": 97,
      "privacyConsent": true,
      "lastVisit": "Kemarin",
      "welcomeDiscountUsed": true
    }
  ],
  "suppliers": [
    {
      "id": "sup_1",
      "code": "SUP-01",
      "name": "PT Beras & Sembako Priangan",
      "category": "Beras, Tepung, Gula & Madu",
      "contact": "0812-2011-8899 (H. Asep)",
      "paymentTerm": "Tunai / Tempo 7 Hari",
      "totalPurchased": 1850000,
      "outstandingDebt": 200000
    },
    {
      "id": "sup_2",
      "code": "SUP-02",
      "name": "Garut Segar Agro",
      "category": "Buah Segar, Sayuran & Daging Ayam",
      "contact": "0813-9400-1122 (Teh Nia)",
      "paymentTerm": "Tunai Harian",
      "totalPurchased": 2450000,
      "outstandingDebt": 0
    },
    {
      "id": "sup_3",
      "code": "SUP-03",
      "name": "Bandung Roastery & Tea House",
      "category": "Kopi Houseblend, Single Origin & Teh",
      "contact": "0856-2210-4455 (Kang Dika)",
      "paymentTerm": "Tempo 14 Hari",
      "totalPurchased": 1980000,
      "outstandingDebt": 250000
    },
    {
      "id": "sup_4",
      "code": "SUP-04",
      "name": "Mitra Barista & Syrup Nusantara",
      "category": "Syrup Bar, Powder & Bakery Pastry",
      "contact": "0811-2233-7788 (Bu Rina)",
      "paymentTerm": "Transfer / Tempo 7 Hari",
      "totalPurchased": 2260000,
      "outstandingDebt": 0
    },
    {
      "id": "sup_5",
      "code": "SUP-05",
      "name": "Distributor Dairy & Cold Storage",
      "category": "Susu UHT, Krimer, Ice Cream & Yakult",
      "contact": "0812-8877-3344 (Pak Budi)",
      "paymentTerm": "Transfer Bank",
      "totalPurchased": 2150000,
      "outstandingDebt": 0
    }
  ],
  "purchases": [
    {
      "id": "PO-201",
      "time": "Hari ini, 08:30",
      "supplierId": "sup_3",
      "supplierName": "Bandung Roastery & Tea House",
      "ingId": "ba004",
      "ingName": "Kopi Houseblend Espresso",
      "qtyGram": 1000,
      "totalCost": 245000,
      "payMethod": "Tunai / Kas"
    },
    {
      "id": "PO-202",
      "time": "Kemarin, 16:00",
      "supplierId": "sup_5",
      "supplierName": "Distributor Dairy & Cold Storage",
      "ingId": "dr010",
      "ingName": "Susu UHT Full Cream (Diamond)",
      "qtyGram": 12000,
      "totalCost": 228000,
      "payMethod": "Transfer Bank"
    },
    {
      "id": "PO-203",
      "time": "Kemarin, 16:00",
      "supplierId": "sup_2",
      "supplierName": "Garut Segar Agro",
      "ingId": "bh024",
      "ingName": "Buah Mangga Harum Manis",
      "qtyGram": 5000,
      "totalCost": 175000,
      "payMethod": "Transfer Bank"
    }
  ],
  "employees": [
    {
      "id": "emp_1",
      "name": "Arfiadjie Rayina",
      "username": "arfiadjie.owner",
      "pin": "1111",
      "division": "Manajemen",
      "role": "PEMILIK",
      "roleLabel": "Pemilik & Manajer Operasional",
      "shift": "Full Monitoring (09:00 - 23:00)",
      "workDays": "Senin - Minggu (Fleksibel)",
      "status": "Aktif",
      "monthlySalary": 0,
      "phone": "0813-****-1929",
      "jobDesk": [
        "Review laporan Laba Rugi, Arus Kas & Neraca harian",
        "Persetujuan belanja stok supplier & pengadaan aset",
        "Evaluasi KPI mingguan seluruh divisi Kafe, Resto & Waiters",
        "Audit selisih kas rekonsiliasi shift & pantau Open Bill belum lunas",
        "Cek stok bahan kritis & kontrol waste etalase harian"
      ],
      "kpiTarget": "Margin bersih >= 20% & akurasi stok >= 98%",
      "kpiScore": 96
    },
    {
      "id": "emp_2",
      "name": "Dimas Pratama",
      "username": "dimas.kasir",
      "pin": "2026",
      "division": "Kasir & Frontliner",
      "role": "KASIR",
      "roleLabel": "Kasir POS & Frontliner",
      "shift": "Shift Pagi-Siang (09:00 - 16:00)",
      "workDays": "Senin - Sabtu",
      "status": "Aktif",
      "monthlySalary": 1900000,
      "phone": "0852-****-3318",
      "jobDesk": [
        "Buka kasir & hitung modal laci awal shift",
        "Layani transaksi tunai, QRIS & verifikasi pesanan meja",
        "Tutup kasir & rekonsiliasi selisih kas shift pagi",
        "Buka kasir, hitung modal laci awal shift & cek koneksi printer/QRIS",
        "Layani transaksi tunai, QRIS, Open Bill & verifikasi pesanan meja",
        "Catat pengeluaran kas kecil operasional laci kasir secara real-time",
        "Pastikan seluruh Open Bill sudah dilunasi sebelum pergantian shift",
        "Tutup kasir, hitung uang fisik & rekonsiliasi selisih kas shift"
      ],
      "kpiTarget": "Selisih kas Rp 0 & kecepatan checkout < 90 detik",
      "kpiScore": 94
    },
    {
      "id": "emp_3",
      "name": "Nadia Kusuma",
      "username": "nadia.barista",
      "pin": "3036",
      "division": "Barista & Kafe",
      "role": "KASIR",
      "roleLabel": "Kasir POS & Barista",
      "shift": "Shift Sore-Malam (16:00 - 23:00)",
      "workDays": "Selasa - Minggu",
      "status": "Aktif",
      "monthlySalary": 1950000,
      "phone": "0819-****-7740",
      "jobDesk": [
        "Kalibrasi mesin espresso, grinder & cek stok bahan kafe per gram",
        "Racik minuman Coffee, Milk Base & Mocktail sesuai resep BOM",
        "Jaga kecepatan saji minuman < 4 menit & kebersihan meja bar",
        "Catat pemakaian bahan & laporkan stok menipis sebelum jam sibuk",
        "Closing bar, backflush mesin espresso, sanitasi alat & rekap kas malam"
      ],
      "kpiTarget": "Ketepatan resep BOM 100% & waktu saji < 4 menit",
      "kpiScore": 92
    },
    {
      "id": "emp_4",
      "name": "Rendi Hermawan",
      "username": "rendi.dapur",
      "pin": "4046",
      "division": "Dapur & Resto",
      "role": "DAPUR",
      "roleLabel": "Kepala Bar & Dapur",
      "shift": "Shift Harian (09:00 - 17:00)",
      "workDays": "Senin - Sabtu",
      "status": "Aktif",
      "monthlySalary": 2100000,
      "phone": "0878-****-9021",
      "jobDesk": [
        "Prep bahan baku & masak batch menu etalase Resto sebelum jam makan siang",
        "Pastikan plating & porsi masakan sesuai standar gramasi resep",
        "Kontrol masa simpan etalase (maks 6 jam) & catat waste bila ada sisa",
        "Jaga kebersihan area kompor, chiller & peralatan masak selama shift",
        "Stock opname bahan mentah dapur & matikan gas/peralatan saat closing"
      ],
      "kpiTarget": "Waste etalase < 3% & zero kehabisan stok jam sibuk",
      "kpiScore": 91
    },
    {
      "id": "emp_5",
      "name": "Siti Rahmawati",
      "username": "siti.waiters",
      "pin": "5056",
      "division": "Waiters & Floor",
      "role": "WAITERS",
      "roleLabel": "Waiters & Layanan Meja (Shift Pagi)",
      "shift": "Shift Pagi-Siang (09:00 - 16:00)",
      "workDays": "Senin - Sabtu",
      "status": "Aktif",
      "monthlySalary": 1750000,
      "phone": "0821-****-4412",
      "jobDesk": [
        "Cek kesiapan meja, nomor QR self-order, tisu & alat makan sebelum buka",
        "Sambut pelanggan, arahkan ke meja & bantu scan QR self-order",
        "Antar pesanan makanan & minuman dari dapur/bar ke meja < 2 menit",
        "Clear-up meja kotor segera setelah tamu selesai & sanitasi permukaan",
        "Jaga kebersihan area lantai 1, cek kondisi toilet & rapikan kursi"
      ],
      "kpiTarget": "Waktu antar pesanan < 2 menit & rating keramahan >= 4.8",
      "kpiScore": 95
    },
    {
      "id": "emp_6",
      "name": "Bagas Saputra",
      "username": "bagas.waiters",
      "pin": "6066",
      "division": "Waiters & Floor",
      "role": "WAITERS",
      "roleLabel": "Waiters & Area Semi-Outdoor (Shift Sore)",
      "shift": "Shift Sore-Malam (15:30 - 23:00)",
      "workDays": "Selasa - Minggu",
      "status": "Aktif",
      "monthlySalary": 1750000,
      "phone": "0857-****-8823",
      "jobDesk": [
        "Handover kondisi meja & Open Bill aktif dari waiters shift pagi",
        "Antar pesanan area lantai 2 & semi-outdoor dengan cepat & ramah",
        "Pastikan meja bersih, tisu/alat makan lengkap & informasi Wi-Fi tersedia",
        "Pantau kebutuhan tamu (tambah pesanan/bill) & koordinasi ke kasir",
        "Closing area semi-outdoor, matikan lampu/AC & kunci akses lantai 2"
      ],
      "kpiTarget": "Zero komplain keterlambatan meja & kebersihan area 98%",
      "kpiScore": 89
    }
  ],
  "attendances": [
    {
      "id": "att_1",
      "employeeId": "emp_2",
      "employeeName": "Dimas Pratama",
      "roleLabel": "Kasir POS & Frontliner",
      "date": "2026-12-03",
      "checkIn": "08:52",
      "status": "Hadir",
      "note": "Tepat waktu, modal awal Rp 300.000",
      "tasksDone": 2,
      "tasksTotal": 3
    },
    {
      "id": "att_2",
      "employeeId": "emp_4",
      "employeeName": "Rendi Hermawan",
      "roleLabel": "Kepala Bar & Dapur",
      "date": "2026-12-03",
      "checkIn": "08:58",
      "status": "Hadir",
      "note": "Persiapan batch etalase pagi selesai",
      "tasksDone": 2,
      "tasksTotal": 3
    },
    {
      "id": "att_3",
      "employeeId": "emp_5",
      "employeeName": "Siti Rahmawati",
      "roleLabel": "Waiters & Layanan Meja (Shift Pagi)",
      "date": "2026-12-03",
      "checkIn": "09:05",
      "status": "Hadir",
      "note": "Area lantai 1 & meja sudah disanitasi",
      "tasksDone": 3,
      "tasksTotal": 3
    }
  ],
  "activityLogs": [
    {
      "id": "ACT-1",
      "time": "Hari ini, 14:25",
      "actor": "Anissya Putri",
      "role": "PEMILIK",
      "module": "Transaksi & POS",
      "action": "Pesanan masuk #ORD-206 (Kopi Susu Gula Aren 2x, Pisang Goreng Katenjo 1x)."
    },
    {
      "id": "ACT-2",
      "time": "Hari ini, 08:30",
      "actor": "Rendi Hermawan",
      "role": "DAPUR",
      "module": "Produk & Inventori",
      "action": "Sinkronisasi database menu minuman, dessert, kode bahan & stok periode 15 Oktober."
    }
  ],
  "shiftReconciliations": [
    {
      "id": "SHF-01",
      "time": "Kemarin, 23:00",
      "cashier": "Dimas Pratama",
      "shiftName": "Shift Sore-Malam",
      "systemCash": 450000,
      "actualCash": 450000,
      "systemQris": 700000,
      "actualQris": 700000,
      "diffCash": 0,
      "diffQris": 0,
      "note": "Sesuai 100%, tidak ada selisih kas laci maupun QRIS."
    }
  ],
  "settings": {
    "name": "Dapoer Katendjo",
    "tagline": "Murah tapi Gak Murahan",
    "ownerName": "Arfiadjie Rayina",
    "whatsapp": "0813-2418-1929",
    "address": "Jl. Cimanuk / Area Pendidikan Garut (2 Lantai & Semi-Outdoor)",
    "openHours": "09:00 – 23:00 WIB (Setiap Hari)",
    "facilities": [
      "2 Lantai & Semi-Outdoor",
      "Area Nugas & Laptop Friendly (Wi-Fi + Colokan)",
      "Musala Nyaman",
      "Parkir Luas Pelajar & Mahasiswa"
    ],
    "receiptHeader": "DAPOER KATENDJO — RESTO & CAFE\n\"Murah tapi Gak Murahan\"",
    "receiptFooter": "Terima kasih telah berkunjung!\nTunjukkan KTM untuk Promo MAHASISWA20.",
    "wifiInfo": "Wi-Fi Area Nugas: Katendjo_Lt2 / Pass: nugashemat2026",
    "showGramOnReceipt": true,
    "socialLinks": {
      "instagram": "https://instagram.com/dapoerkatendjo",
      "tiktok": "https://tiktok.com/@dapoerkatendjo",
      "whatsappOrder": "https://wa.me/6281324181929",
      "maps": "https://maps.google.com/?q=Dapoer+Katendjo+Garut"
    }
  },
  "salesReturn": 0,
  "otherTaxExpense": 0,
  "baseInitialCash": 3200000,
  "baseOwnerCapitalOffset": 0
});
