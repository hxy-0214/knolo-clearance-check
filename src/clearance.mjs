// All lengths are integer micrometres. Both ends of each interval are included.
function bounds(name, range, min) {
  if (!Array.isArray(range) || range.length !== 2 ||
      !Number.isSafeInteger(range[0]) || !Number.isSafeInteger(range[1]) ||
      range[0] < min || range[0] > range[1]) throw new RangeError('Invalid ' + name)
  return range
}

export function judge([low, high], [min, max]) {
  if (low >= min && high <= max) return 'Pass'
  if (high < min || low > max) return 'Reject'
  return 'Recheck'
}

export function assess(order, drawing, batch) {
  if (!order.part || drawing.part !== order.part || batch.part !== order.part) throw Error('Wrong part')
  if (!order.revision || drawing.revision !== order.revision) throw Error('Wrong drawing revision')
  if (!order.lot || batch.lot !== order.lot) throw Error('Wrong lot')
  if (drawing.unit !== 'um' || batch.unit !== 'um') throw Error('Expected micrometres')

  const [boreMin, boreMax] = bounds('bore', drawing.bore, 1)
  const limits = bounds('clearance', drawing.clearance, 0)
  const [small, large] = bounds('readings', batch.readings, 1)
  const e = batch.errorBound
  if (e === null) return { verdict: 'Hold', pin: null, gap: null }
  if (!Number.isSafeInteger(e) || e < 0) throw new RangeError('Invalid error bound')

  const pin = bounds('pin diameter', [small - e, large + e], 1)
  // The tightest combination uses the largest pin in the smallest bore.
  const gap = [boreMin - pin[1], boreMax - pin[0]]
  return { verdict: judge(gap, limits), pin, gap }
}
