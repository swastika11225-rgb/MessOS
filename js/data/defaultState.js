// Demo data and initial application state
// Helper to build dynamic upcoming dates starting tomorrow so the 12-hour timer is realistic and live
    function buildUpcomingAttendanceDates() {
      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const presets = [
        { breakfast: true, lunch: true, snacks: true, dinner: true, baseOptOuts: 14, mealChoices: { dinner: 'non-veg' } },
        { breakfast: true, lunch: true, snacks: true, dinner: true, baseOptOuts: 9, mealChoices: { breakfast: 'veg', dinner: 'non-veg' } },
        { breakfast: true, lunch: false, snacks: true, dinner: true, baseOptOuts: 18, mealChoices: {} },
        { breakfast: true, lunch: true, snacks: false, dinner: false, baseOptOuts: 26, mealChoices: { lunch: 'non-veg', dinner: 'non-veg' } },
        { breakfast: false, lunch: false, snacks: true, dinner: false, baseOptOuts: 42, mealChoices: {} }
      ];

      const now = new Date();
      return presets.map((preset, idx) => {
        const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + idx + 1);
        const dayName = dayNames[target.getDay()];
        const shortDay = dayName.slice(0, 3);
        const dateLabel = `${shortDay}, ${monthNames[target.getMonth()]} ${target.getDate()}`;
        const isoDate = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
        return {
          isoDate,
          date: dateLabel,
          day: dayName,
          breakfast: preset.breakfast,
          lunch: preset.lunch,
          snacks: preset.snacks,
          dinner: preset.dinner,
          mealChoices: preset.mealChoices,
          baseOptOuts: preset.baseOptOuts
        };
      });
    }

// Default initial state
    const defaultState = {
      role: 'student', // 'student' | 'admin'
      dietaryPref: 'non-veg', // 'veg' | 'non-veg'
      menuFilter: 'all', // 'all' | 'veg' | 'non-veg'
      activeTab: 'menu',
      selectedDay: 'Tuesday',
      totalStudents: 240,
      baseVegBoarders: 142,
      menu: {
        Monday: {
          breakfast: { vegItems: 'Aloo Paratha, Curd, Mint Chutney, Ginger Tea', nonVegItems: '', type: 'veg' },
          lunch: { vegItems: 'Dal Tadka, Jeera Rice, Aloo Gobhi, Phulka, Green Salad', nonVegItems: '', type: 'veg' },
          snacks: { vegItems: 'Veg Samosa (2 pcs), Tamarind Chutney, Filter Coffee', nonVegItems: '', type: 'veg' },
          dinner: { vegItems: 'Paneer Butter Masala, Tandoori Roti, Steamed Rice, Gulab Jamun', nonVegItems: '', type: 'veg' }
        },
        Tuesday: {
          breakfast: { vegItems: 'Idli Sambar, Coconut Chutney, Medu Vada, Coffee', nonVegItems: '', type: 'veg' },
          lunch: { vegItems: 'Rajma Masala, Steamed Rice, Bhindi Fry, Chapati, Boondi Raita', nonVegItems: '', type: 'veg' },
          snacks: { vegItems: 'Bhel Puri, Sev, Lemon Tea', nonVegItems: '', type: 'veg' },
          dinner: { vegItems: 'Soya Chaap & Matar Paneer Masala, Phulka, Dal Fry, Jeera Rice', nonVegItems: 'Dhaba Egg Curry (2 Eggs), Phulka, Dal Fry, Jeera Rice', type: 'both' }
        },
        Wednesday: {
          breakfast: { vegItems: 'Poha with Peanuts, Jalebi, Banana, Ginger Tea', nonVegItems: 'Poha with Peanuts, Boiled Eggs (2 pcs), Ginger Tea', type: 'both' },
          lunch: { vegItems: 'Kadhi Pakora, Steamed Rice, Mix Veg, Chapati, Papad', nonVegItems: '', type: 'veg' },
          snacks: { vegItems: 'Bread Pakora, Tomato Ketchup, Masala Chai', nonVegItems: '', type: 'veg' },
          dinner: { vegItems: 'Veg Subz Dum Biryani, Paneer Tikka Gravy, Boondi Raita', nonVegItems: 'Hyderabadi Chicken Biryani, Mirchi Ka Salan, Raita', type: 'both' }
        },
        Thursday: {
          breakfast: { vegItems: 'Masala Dosa, Sambar, Tomato Chutney, Milk / Tea', nonVegItems: '', type: 'veg' },
          lunch: { vegItems: 'Chole Masala, Puri / Chapati, Pulao, Cucumber Salad', nonVegItems: '', type: 'veg' },
          snacks: { vegItems: 'Sweet Corn Chaat, Iced Lemon Tea', nonVegItems: '', type: 'veg' },
          dinner: { vegItems: 'Dal Makhani, Garlic Naan / Roti, Jeera Rice, Fruit Custard', nonVegItems: '', type: 'veg' }
        },
        Friday: {
          breakfast: { vegItems: 'Upma, Veg Cutlet, Bread Butter Jam, Coffee', nonVegItems: '', type: 'veg' },
          lunch: { vegItems: 'Mushroom Masala, Dal Palak, Steamed Rice, Phulka, Fryums', nonVegItems: 'Mustard Fish Curry, Dal Palak, Steamed Rice, Phulka', type: 'both' },
          snacks: { vegItems: 'Pav Bhaji, Chopped Onions, Ginger Tea', nonVegItems: '', type: 'veg' },
          dinner: { vegItems: 'Kadai Paneer, Roomali Roti, Steamed Rice, Vanilla Ice Cream', nonVegItems: 'Butter Chicken, Roomali Roti, Steamed Rice, Vanilla Ice Cream', type: 'both' }
        },
        Saturday: {
          breakfast: { vegItems: 'Chole Bhature, Pickle, Sweet Lassi / Tea', nonVegItems: '', type: 'veg' },
          lunch: { vegItems: 'Moong Dal, Veg Pulao, Cabbage Mutter, Chapati, Curd', nonVegItems: '', type: 'veg' },
          snacks: { vegItems: 'Aloo Tikki Chaat, Masala Chai', nonVegItems: '', type: 'veg' },
          dinner: { vegItems: 'Veg Manchurian, Hakka Noodles, Fried Rice, Hot & Sour Soup', nonVegItems: '', type: 'veg' }
        },
        Sunday: {
          breakfast: { vegItems: 'Paneer Kulcha, Chana, Moong Sprouts, Filter Coffee', nonVegItems: 'Paneer Kulcha, Masala Omelette, Filter Coffee', type: 'both' },
          lunch: { vegItems: 'Special Thali: Dal Fry, Peas Pulao, Shahi Paneer, Puri, Rasmalai', nonVegItems: '', type: 'veg' },
          snacks: { vegItems: 'Veg Cheese Maggi, Cold Coffee', nonVegItems: '', type: 'veg' },
          dinner: { vegItems: 'Light Moong Khichdi, Aloo Chokha, Papad, Pickle, Warm Milk', nonVegItems: '', type: 'veg' }
        }
      },
      attendance: buildUpcomingAttendanceDates(),
      billing: {
        baseFee: 3600,
        establishmentFee: 250,
        isPaid: false,
        extras: [
          { id: 'paneer', name: 'Special Paneer / Chicken Bowl', price: 60, qty: 2 },
          { id: 'milk', name: 'Badam Masala Milk (250ml)', price: 25, qty: 4 },
          { id: 'eggs', name: 'Boiled Eggs (Pair)', price: 15, qty: 0 },
          { id: 'curd', name: 'Extra Thick Curd Cup', price: 20, qty: 0 }
        ]
      },
      feedbacks: [
        { id: 1, student: 'Rohan Kulkarni (Block A)', meal: 'Lunch', rating: 5, tag: 'Taste & Spice', comment: 'Today’s Rajma Masala and Boondi Raita tasted just like home! Great portion sizes.', time: '2 hours ago' },
        { id: 2, student: 'Ananya Verma (Block B)', meal: 'Breakfast', rating: 4, tag: 'Hygiene & Cleanliness', comment: 'Dining hall tables and plate counters were spotless today. Tea could be slightly hotter.', time: '5 hours ago' },
        { id: 3, student: 'Siddharth Nair (Block A)', meal: 'Dinner', rating: 4, tag: 'Portion Quantity', comment: 'Paneer Butter Masala was delicious, appreciate the quick refill on hot rotis.', time: 'Yesterday' },
        { id: 4, student: 'Meera Joshi (Block B)', meal: 'Snacks', rating: 5, tag: 'Menu Suggestion', comment: 'Loved the Pav Bhaji evening snack! Would love to see Masala Dosa twice a week.', time: '2 days ago' }
      ]
    };

export { buildUpcomingAttendanceDates, defaultState };
