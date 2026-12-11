export const circuit = ['selva', 'gardena', 'corvara', 'campolongo', 'arabba', 'pordoi', 'canazei', 'sella'];

const guidance = {
  'selva-gardena': ['Start on the Dantercepies side of Selva and follow the orange circuit signs toward Passo Gardena.', 'Follow the green signs through the Dantercepies sector back toward Selva. Check whether village access is skiable.'],
  'gardena-corvara': ['Follow the orange signs toward Colfosco, then continue toward Corvara through Alta Badia.', 'Head toward Colfosco from Corvara and follow the green circuit signs up toward Gardena.'],
  'corvara-campolongo': ['In Corvara, follow the orange signs toward the Campolongo sector, away from Colfosco.', 'Take the Alta Badia connections from Campolongo toward Corvara and follow the green signs through the village.'],
  'campolongo-arabba': ['Use the orange connections from Campolongo down toward Arabba. Look for the onward lift through town if continuing.', 'From Arabba, follow the green signs toward Campolongo on the Alta Badia side of the village.'],
  'arabba-pordoi': ['Use the Arabba connection through town and follow the orange signs toward the Pordoi sector.', 'Follow the green signs toward Arabba through the Pordoi sector. Check onward lifts if you are crossing the village.'],
  'pordoi-canazei': ['Continue through the Belvedere sector. For Canazei village, check the Pecol lift or marked descent serving town.', 'From Canazei, use the Pecol connection to reach the ski circuit. Join the green route through Belvedere toward Arabba.'],
  'canazei-sella': ['Join the loop above Canazei via Pecol. Follow the orange signs toward the Col Rodella and Sella sectors.', 'Follow the green route toward the Val di Fassa side. Use the marked Belvedere/Pecol connection if finishing in Canazei.'],
  'sella-selva': ['Follow the orange signs toward Val Gardena through the Plan de Gralba and Ciampinoi sectors, then return to Selva.', 'Leave Selva from the Ciampinoi side and follow the green signs toward Plan de Gralba and the Sella sector.']
};

export function circuitLegs(stops, direction) {
  const step = direction === 'green' ? -1 : 1;
  const legs = [];
  for (let index = 1; index < stops.length; index += 1) {
    let current = circuit.indexOf(stops[index - 1]);
    const destination = circuit.indexOf(stops[index]);
    if (current < 0 || destination < 0) continue;
    while (current !== destination) {
      const next = (current + step + circuit.length) % circuit.length;
      const from = circuit[current];
      const to = circuit[next];
      const instructions = step === 1 ? guidance[`${from}-${to}`][0] : guidance[`${to}-${from}`][1];
      legs.push({ from, to, instructions });
      current = next;
    }
  }
  return legs;
}

export function tracedLegs(stops) {
  return stops.slice(1).flatMap((to, index) => {
    const from = stops[index];
    const distance = (circuit.indexOf(to) - circuit.indexOf(from) + circuit.length) % circuit.length;
    return distance === 1 || distance === circuit.length - 1
      ? circuitLegs([from, to], distance === 1 ? 'orange' : 'green')
      : [{ from, to, instructions: 'The trace skips a mapped checkpoint here. Follow marked pistes and check the official piste map for a connection.' }];
  });
}

export function sampleCircuit(path, places) {
  const length = path.getTotalLength();
  const samples = Array.from({ length: 441 }, (_, index) => path.getPointAtLength(length * index / 440));
  const indices = Object.fromEntries(places.map(place => {
    let nearest = 0;
    for (let index = 1; index < samples.length - 1; index += 1) {
      const distance = point => (point.x - place.x) ** 2 + (point.y - place.y) ** 2;
      if (distance(samples[index]) < distance(samples[nearest])) nearest = index;
    }
    return [place.id, nearest];
  }));
  return (from, to) => {
    const start = indices[from];
    const end = indices[to];
    const direction = (circuit.indexOf(to) - circuit.indexOf(from) + circuit.length) % circuit.length === 1 ? 1 : -1;
    const points = [samples[start]];
    for (let index = start; index !== end;) {
      index = (index + direction + 440) % 440;
      points.push(samples[index]);
    }
    return points.map(point => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
  };
}

export function traceCheckpoints(points, places) {
  const stops = [];
  for (const point of points) {
    const closest = places.find(place => Math.hypot((point.x - place.x) / 760, (point.y - place.y) / 510) < .043);
    if (closest && closest.id !== stops.at(-1)) stops.push(closest.id);
  }
  return stops;
}
