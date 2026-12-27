// Public template, never derived at runtime from a customer's account. Sample PLN
// prices are for onboarding, not supplier quotations. Unverified diet flags stay off.
type Allergen = 'Gluten' | 'Jaja' | 'Mleko' | 'Orzechy' | 'Orzeszki ziemne' | 'Soja' | 'Sezam' | 'Dwutlenek siarki';
type Item = [name: string, price: number, allergens?: Allergen[], pieceGrams?: number];
const milk: Allergen[] = ['Mleko'];
const gluten: Allergen[] = ['Gluten'];
const eggs: Allergen[] = ['Jaja'];
const nuts: Allergen[] = ['Orzechy'];
const groups: Record<string, Item[]> = {
  'Mąki i skrobie': [
    ['Mąka pszenna tortowa typ 450', 4, gluten], ['Mąka pszenna typ 500', 4, gluten],
    ['Mąka pszenna typ 550', 4.5, gluten], ['Mąka pszenna chlebowa typ 750', 5, gluten],
    ['Mąka pszenna Manitoba', 9, gluten], ['Mąka orkiszowa jasna', 9, gluten],
    ['Mąka żytnia typ 2000', 6, gluten], ['Mąka owsiana', 9, gluten],
    ['Mąka ryżowa', 10], ['Mąka kukurydziana', 7], ['Mąka gryczana', 11],
    ['Mąka ziemniaczana (skrobia)', 8], ['Skrobia kukurydziana', 11], ['Skrobia z tapioki', 15],
    ['Kasza manna', 6, gluten], ['Płatki owsiane', 7, gluten],
  ],
  'Cukry i słodziki': [
    ['Cukier', 4], ['Cukier drobny', 6], ['Cukier puder', 7], ['Cukier brązowy', 10],
    ['Cukier muscovado', 18], ['Cukier trzcinowy', 9], ['Cukier waniliowy', 55],
    ['Cukier inwertowany', 22], ['Dekstroza (glukoza krystaliczna)', 13], ['Trehaloza', 35],
    ['Izomalt', 33], ['Erytrytol', 18], ['Ksylitol', 32], ['Maltodekstryna', 17], ['Inulina', 38],
  ],
  'Miody i syropy': [
    ['Miód wielokwiatowy', 38], ['Miód gryczany', 48], ['Miód akacjowy', 48],
    ['Syrop glukozowy', 15], ['Syrop klonowy', 65], ['Syrop z agawy', 36],
    ['Syrop z kwiatów czarnego bzu', 28], ['Melasa trzcinowa', 21],
  ],
  'Nabiał': [
    ['Mleko 3,2%', 4, milk], ['Mleko 2%', 4, milk], ['Mleko 0,5%', 4, milk],
    ['Mleko w proszku pełne', 34, milk], ['Mleko w proszku odtłuszczone', 28, milk],
    ['Mleko zagęszczone słodzone', 17, milk], ['Mleko zagęszczone niesłodzone', 12, milk],
    ['Śmietanka 30%', 17, milk], ['Śmietanka 31%', 18, milk], ['Śmietanka 36%', 21, milk],
    ['Śmietanka 42%', 25, milk], ['Śmietana kwaśna 18%', 11, milk], ['Crème fraîche', 26, milk],
    ['Mascarpone', 33, milk], ['Twaróg sernikowy', 18, milk], ['Twaróg półtłusty', 19, milk],
    ['Serek śmietankowy', 28, milk], ['Ricotta', 26, milk], ['Jogurt naturalny', 8, milk],
    ['Jogurt grecki', 12, milk], ['Maślanka', 6, milk], ['Kefir', 6, milk],
  ],
  'Jaja': [
    ['Jajko M', 1, eggs, 50], ['Jajko L', 1.2, eggs, 60], ['Masa jajowa pasteryzowana', 17, eggs],
    ['Białka pasteryzowane', 14, eggs], ['Żółtka pasteryzowane', 33, eggs], ['Albumina jajeczna', 145, eggs],
  ],
  'Masła i oleje': [
    ['Masło 82%', 36, milk], ['Masło klarowane', 51, milk], ['Masło bezwodne', 54, milk],
    ['Masło palone', 47, milk], ['Masło do laminowania', 49, milk], ['Olej rzepakowy', 9],
    ['Olej słonecznikowy', 10], ['Olej kokosowy', 23], ['Olej z pestek winogron', 31],
    ['Olej z pestek dyni', 78], ['Olej z orzechów laskowych', 117, nuts], ['Oliwa z oliwek', 42],
  ],
  'Produkty roślinne i kokos': [
    ['Napój sojowy', 9, ['Soja']], ['Napój migdałowy', 10, nuts], ['Napój owsiany', 9, gluten],
    ['Jogurt sojowy', 16, ['Soja']], ['Mleko kokosowe', 15], ['Śmietanka kokosowa', 26],
    ['Wiórki kokosowe', 19], ['Mąka kokosowa', 15], ['Pasta kokosowa', 39], ['Chipsy kokosowe', 28],
  ],
  'Czekolada i kakao': [
    ['Czekolada biała 30% (z lecytyną sojową)', 65, ['Mleko','Soja']],
    ['Czekolada biała 34% (z lecytyną sojową)', 74, ['Mleko','Soja']],
    ['Czekolada mleczna 35% (z lecytyną sojową)', 68, ['Mleko','Soja']],
    ['Czekolada mleczna 41% (z lecytyną sojową)', 75, ['Mleko','Soja']],
    ['Czekolada gorzka 54% (z lecytyną sojową)', 63, ['Soja']],
    ['Czekolada gorzka 64% (z lecytyną sojową)', 74, ['Soja']],
    ['Czekolada gorzka 70% (z lecytyną sojową)', 77, ['Soja']],
    ['Czekolada karmelowa (z lecytyną sojową)', 90, ['Mleko','Soja']],
    ['Gianduja mleczna z orzechami laskowymi i soją', 95, ['Mleko','Orzechy','Soja']],
    ['Miazga kakaowa 100%', 90], ['Masło kakaowe', 115], ['Kakao naturalne', 52],
    ['Kakao alkalizowane', 68], ['Kakao czarne', 79], ['Nibsy kakaowe', 75],
  ],
  'Orzechy i nasiona': [
    ['Migdały blanszowane', 49, nuts], ['Płatki migdałowe', 53, nuts], ['Mąka migdałowa', 48, nuts],
    ['Mąka z orzechów laskowych', 59, nuts], ['Orzechy laskowe', 55, nuts], ['Orzechy laskowe prażone', 66, nuts],
    ['Orzechy włoskie', 46, nuts], ['Orzechy pekan', 76, nuts], ['Orzechy makadamia', 108, nuts],
    ['Orzechy nerkowca', 48, nuts], ['Orzeszki ziemne', 22, ['Orzeszki ziemne']],
    ['Pistacje łuskane', 119, nuts], ['Pistacje zielone blanszowane', 175, nuts], ['Mąka pistacjowa', 125, nuts],
    ['Sezam biały', 19, ['Sezam']], ['Sezam czarny', 32, ['Sezam']], ['Mak niebieski', 23],
    ['Pestki dyni', 31], ['Nasiona słonecznika', 12], ['Nasiona chia', 21],
  ],
  'Pasty i praliny': [
    ['Pasta pistacjowa 100%', 150, nuts], ['Pasta z orzechów laskowych 100%', 76, nuts],
    ['Pasta migdałowa 100%', 70, nuts], ['Pasta z orzechów makadamia', 145, nuts],
    ['Masło orzechowe arachidowe', 32, ['Orzeszki ziemne']], ['Tahini (pasta sezamowa)', 35, ['Sezam']],
    ['Praliné pistacjowe', 110, nuts], ['Praliné z orzechów laskowych', 69, nuts],
    ['Praliné migdałowe', 64, nuts], ['Marcepan migdałowy', 46, nuts],
  ],
  'Owoce świeże': [
    ['Maliny świeże', 55], ['Truskawki świeże', 23], ['Borówki świeże', 36], ['Jeżyny świeże', 58],
    ['Wiśnie świeże', 17], ['Czereśnie świeże', 24], ['Porzeczki czerwone świeże', 25],
    ['Śliwki świeże', 9], ['Morele świeże', 18], ['Brzoskwinie świeże', 13], ['Jabłka', 5], ['Gruszki', 8],
    ['Banany', 7], ['Pomarańcze', 8], ['Cytryny', 10], ['Limonki', 21], ['Mandarynki', 11],
    ['Mango świeże', 20], ['Marakuja świeża', 68], ['Ananas świeży', 10], ['Figi świeże', 45], ['Rabarbar', 14],
  ],
  'Owoce mrożone': [
    ['Maliny mrożone', 29], ['Truskawki mrożone', 15], ['Wiśnie mrożone bez pestek', 19],
    ['Porzeczki czarne mrożone', 18], ['Porzeczki czerwone mrożone', 19], ['Jagody mrożone', 37],
    ['Borówki mrożone', 27], ['Jeżyny mrożone', 26], ['Brusznice mrożone', 35], ['Żurawina mrożona', 22],
    ['Mango mrożone w kostce', 24], ['Morele mrożone', 19], ['Śliwki mrożone', 12],
  ],
  'Purée owocowe': [
    ['Purée malinowe', 41], ['Purée truskawkowe', 32], ['Purée wiśniowe', 38], ['Purée z mango', 39],
    ['Purée z marakui', 49], ['Purée z yuzu', 108], ['Purée z bergamotki', 65], ['Purée z kalamansi', 58],
    ['Purée z limonki', 48], ['Purée cytrynowe', 39], ['Purée z czerwonej pomarańczy', 46],
    ['Purée z czarnej porzeczki', 36], ['Purée z czerwonej porzeczki', 38], ['Purée z rokitnika', 50],
    ['Purée z żurawiny', 42], ['Purée śliwkowe', 31], ['Purée z moreli', 33], ['Purée z brzoskwini', 34],
    ['Purée z zielonego jabłka', 33], ['Purée bananowe', 29], ['Purée gruszkowe', 34],
    ['Purée kokosowe', 44], ['Purée z ananasa', 38], ['Purée z liczi', 54],
  ],
  'Bakalie i owoce liofilizowane': [
    ['Maliny liofilizowane', 210], ['Truskawki liofilizowane', 159], ['Wiśnie liofilizowane', 185],
    ['Porzeczka czarna liofilizowana', 165], ['Mango liofilizowane', 180], ['Śliwki suszone', 26],
    ['Śliwki wędzone', 35], ['Morele suszone siarkowane', 41, ['Dwutlenek siarki']], ['Daktyle suszone', 22],
    ['Rodzynki niesiarkowane', 18], ['Żurawina suszona', 29], ['Skórka pomarańczowa kandyzowana', 26],
  ],
  'Żelowanie i stabilizacja': [
    ['Żelatyna w proszku 200 Bloom', 83], ['Żelatyna w listkach 180 Bloom', 129],
    ['Agar-agar', 119], ['Pektyna NH', 195], ['Pektyna żółta', 155], ['Pektyna 325 NH 95', 224],
    ['Guma ksantanowa', 88], ['Guma guar', 65], ['Guma tara', 140], ['Karagen kappa', 148],
    ['Mączka chleba świętojańskiego', 162], ['Lecytyna sojowa', 80, ['Soja']], ['Lecytyna słonecznikowa', 89],
    ['Kwas cytrynowy', 19], ['Kwas winowy', 56], ['Cytrynian sodu', 35],
  ],
  'Dodatki do wypieków': [
    ['Drożdże świeże', 12], ['Drożdże instant', 58], ['Soda oczyszczona', 10], ['Proszek do pieczenia na skrobi kukurydzianej', 23],
    ['Kamień winny', 68], ['Biszkopty savoiardi', 29, ['Gluten','Jaja']], ['Prażynka francuska maślana', 78, ['Gluten','Mleko']],
    ['Ciasto francuskie maślane', 32, ['Gluten','Mleko']], ['Ciasto filo', 27, gluten], ['Ciasto kataifi', 44, gluten],
  ],
  'Przyprawy i zioła': [
    ['Sól', 3], ['Sól w płatkach', 90], ['Sól wędzona', 58], ['Wanilia w laskach', 12, [], 4],
    ['Pasta waniliowa', 295], ['Ekstrakt waniliowy', 310], ['Cynamon mielony', 39], ['Kardamon mielony', 133],
    ['Goździki', 83], ['Gałka muszkatołowa', 85], ['Anyż gwiazdkowy', 78], ['Imbir świeży', 23],
    ['Imbir mielony', 39], ['Pieprz czarny', 55], ['Pieprz różowy', 137], ['Ziele angielskie', 69],
    ['Jałowiec', 65], ['Mięta świeża', 90], ['Bazylia świeża', 88], ['Tymianek świeży', 103],
    ['Rozmaryn świeży', 95], ['Skórka z cytryny', 82], ['Skórka z limonki', 99], ['Skórka z pomarańczy', 64],
  ],
  'Kawa i herbata': [
    ['Kawa ziarnista', 77], ['Kawa mielona', 68], ['Kawa rozpuszczalna', 120], ['Espresso', 27],
    ['Matcha', 330], ['Herbata Earl Grey', 90], ['Herbata jaśminowa', 131], ['Herbata zielona', 75],
  ],
  'Woda i soki': [
    ['Woda', 0.02], ['Sok z cytryny', 18], ['Sok z limonki', 24], ['Sok pomarańczowy', 10],
    ['Sok jabłkowy', 7], ['Sok z czarnej porzeczki', 14], ['Sok imbirowy', 65], ['Woda różana', 38],
    ['Woda z kwiatu pomarańczy', 41], ['Ocet jabłkowy', 13], ['Ocet balsamiczny z siarczynami', 33, ['Dwutlenek siarki']],
  ],
  'Alkohole': [
    ['Rum ciemny', 85], ['Rum biały', 76], ['Amaretto', 89], ['Likier pomarańczowy', 118],
    ['Likier kokosowy', 86], ['Likier kawowy', 91], ['Whisky', 99], ['Gin', 81], ['Śliwowica', 125],
    ['Wódka', 55], ['Spirytus', 119], ['Koniak', 178],
  ],
};

export const starterCategories = Object.keys(groups).map(name => ({ id: name, name }));
export const starterIngredients = Object.entries(groups).flatMap(([category_id, items]) =>
  items.map(([name, cost_per_unit, allergens = [], weight_per_piece_g]) => ({
    name, category_id, cost_per_unit, allergens, weight_per_piece_g,
    unit: weight_per_piece_g ? 'szt' : 'kg',
    is_vegan: false, is_gluten_free: false, is_lactose_free: false,
  })),
);
