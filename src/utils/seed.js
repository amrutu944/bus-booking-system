require('dotenv').config();
const bcrypt = require('bcryptjs');
const { sequelize, User, Route, Stop, Bus, Schedule } = require('../models');
const { generateSeatsForBus } = require('../services/seatLayoutService');
const { generateTripsForSchedule } = require('../services/tripGenerationService');

async function seed() {
  const syncOptions = process.env.DB_DIALECT === 'sqlite' ? { force: true } : { alter: true };
  await sequelize.sync(syncOptions);

  // Admin user
  const adminPassword = await bcrypt.hash('Admin@123', 10);
  const [admin] = await User.findOrCreate({
    where: { email: 'admin@bitcot.com' },
    defaults: { name: 'Admin', password_hash: adminPassword, role: 'admin' }
  });

  // Demo rider
  const userPassword = await bcrypt.hash('User@123', 10);
  await User.findOrCreate({
    where: { email: 'rider@example.com' },
    defaults: { name: 'Demo Rider', password_hash: userPassword, role: 'user' }
  });

  // Route: Bengaluru -> Chennai with 3 initial stops
  const [route] = await Route.findOrCreate({
    where: { source: 'Bengaluru', destination: 'Chennai' },
    defaults: { distance_km: 350 }
  });

  const existingStops = await Stop.count({ where: { route_id: route.id } });
  if (existingStops === 0) {
    await Stop.bulkCreate([
      { route_id: route.id, name: 'Bengaluru (Majestic)', sequence_order: 10, arrival_offset_min: 0 },
      { route_id: route.id, name: 'Vellore', sequence_order: 20, arrival_offset_min: 180 },
      { route_id: route.id, name: 'Chennai (Koyambedu)', sequence_order: 30, arrival_offset_min: 360 }
    ]);
  }

  // Bus with a simple 2x2 seater layout, single deck
  let bus = await Bus.findOne({ where: { bus_number: 'KA-01-AB-1234' } });
  if (!bus) {
    bus = await Bus.create({
      bus_number: 'KA-01-AB-1234',
      operator_name: 'Bitcot Travels',
      bus_type: 'ac_seater',
      seat_layout: { decks: 1, rows: 10, cols: 5, aisleAfterCol: 2, seatType: 'seater' },
      amenities: ['wifi', 'charging', 'water_bottle'],
      total_seats: 0
    });
    const seats = await generateSeatsForBus(bus, null);
    bus.total_seats = seats.length;
    await bus.save();
  }

  // Schedule: departs 08:00, arrives 14:00, runs daily
  let schedule = await Schedule.findOne({ where: { bus_id: bus.id, route_id: route.id } });
  if (!schedule) {
    schedule = await Schedule.create({
      bus_id: bus.id,
      route_id: route.id,
      departure_time: '08:00:00',
      arrival_time: '14:00:00',
      days_of_week: ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
      base_fare: 799.0
    });
  }

  // Generate trips for the next 7 days
  const start = new Date();
  const end = new Date();
  end.setDate(end.getDate() + 7);
  const trips = await generateTripsForSchedule(
    schedule.id,
    start.toISOString().slice(0, 10),
    end.toISOString().slice(0, 10)
  );

  console.log('Seed complete.');
  console.log(`Admin login: admin@bitcot.com / Admin@123`);
  console.log(`Rider login: rider@example.com / User@123`);
  console.log(`Route: ${route.source} -> ${route.destination} (id ${route.id})`);
  console.log(`Bus: ${bus.bus_number} (id ${bus.id}), ${bus.total_seats} seats`);
  console.log(`Schedule id: ${schedule.id}`);
  console.log(`Trips created/existing in range: check trips table (schedule ${schedule.id})`);
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
