const { sequelize, Stop } = require('../models');

/**
 * Inserts a new intermediate stop between two existing stops on a route
 * without disrupting existing sequence numbers, by using fractional-style
 * spacing (sequence_order is seeded in multiples of 10 at route creation).
 * If the gap between neighbors is too tight (diff <= 1), the whole route's
 * stops are renumbered in multiples of 10 first, then the insert proceeds.
 */
async function addIntermediateStop({ routeId, name, afterStopId, arrivalOffsetMin }) {
  return sequelize.transaction(async (t) => {
    const stops = await Stop.findAll({
      where: { route_id: routeId },
      order: [['sequence_order', 'ASC']],
      transaction: t,
      lock: t.LOCK.UPDATE
    });

    if (stops.length === 0) {
      throw Object.assign(new Error('Route has no stops defined yet'), { statusCode: 400 });
    }

    const afterIdx = stops.findIndex((s) => s.id === afterStopId);
    if (afterIdx === -1) {
      throw Object.assign(new Error('afterStopId not found on this route'), { statusCode: 404 });
    }

    const afterStop = stops[afterIdx];
    const nextStop = stops[afterIdx + 1]; // may be undefined if inserting at the end

    let newOrder;
    if (!nextStop) {
      newOrder = afterStop.sequence_order + 10;
    } else if (nextStop.sequence_order - afterStop.sequence_order > 1) {
      newOrder = Math.floor((afterStop.sequence_order + nextStop.sequence_order) / 2);
    } else {
      // Not enough room - renumber all stops in multiples of 10, then retry insert
      for (let i = 0; i < stops.length; i++) {
        stops[i].sequence_order = (i + 1) * 10;
        await stops[i].save({ transaction: t });
      }
      newOrder = afterStop.sequence_order + 5;
    }

    const stop = await Stop.create({
      route_id: routeId,
      name,
      sequence_order: newOrder,
      arrival_offset_min: arrivalOffsetMin,
      is_intermediate: true
    }, { transaction: t });

    return stop;
  });
}

module.exports = { addIntermediateStop };
