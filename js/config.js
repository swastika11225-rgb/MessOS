// Shared application configuration
const STORAGE_KEY = 'annapurna_mess_os_v3';

    const MEAL_RATES = {
      breakfast: 35,
      lunch: 55,
      snacks: 20,
      dinner: 55
    };

    const MEAL_TIMINGS = {
      breakfast: '07:30 AM – 09:30 AM',
      lunch: '12:30 PM – 02:30 PM',
      snacks: '05:00 PM – 06:00 PM',
      dinner: '08:00 PM – 09:45 PM'
    };

    const MEAL_START_HOURS = {
      breakfast: { hour: 7, minute: 30 },
      lunch: { hour: 12, minute: 30 },
      snacks: { hour: 17, minute: 0 },
      dinner: { hour: 20, minute: 0 }
    };

    const CUTOFF_HOURS = 12;

export { STORAGE_KEY, MEAL_RATES, MEAL_TIMINGS, MEAL_START_HOURS, CUTOFF_HOURS };
