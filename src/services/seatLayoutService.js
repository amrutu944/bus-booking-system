const { Seat } = require('../models');

/**
 * Generates physical Seat rows for a bus from its seat_layout blueprint.
 * Blueprint shape: { decks: 1|2, rows: number, cols: number, aisleAfterCol: number, seatType }
 * Column at aisleAfterCol is skipped as the aisle (not an actual seat).
 */
async function generateSeatsForBus(bus, transaction) {
  const layout = bus.seat_layout;
  const decks = layout.decks || 1;
  const seatsToCreate = [];
  const decksList = decks === 2 ? ['lower', 'upper'] : ['lower'];

  let seatCounter = 1;
  for (const deck of decksList) {
    for (let row = 1; row <= layout.rows; row++) {
      for (let col = 1; col <= layout.cols; col++) {
        if (col === layout.aisleAfterCol) continue; // aisle gap, not a seat
        const berth = col === 1 || col === layout.cols ? 'window' : (col === layout.aisleAfterCol + 1 || col === layout.aisleAfterCol - 1 ? 'aisle' : 'middle');
        seatsToCreate.push({
          bus_id: bus.id,
          seat_number: `${deck === 'upper' ? 'U' : 'L'}${seatCounter}`,
          deck,
          row,
          col,
          seat_type: layout.seatType || 'seater',
          berth_type: berth
        });
        seatCounter++;
      }
    }
  }

  return Seat.bulkCreate(seatsToCreate, { transaction });
}

module.exports = { generateSeatsForBus };
