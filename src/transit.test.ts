import { describe, expect, it } from 'vitest'
import { readArrival } from './transit'

describe('arrivals from the server', () => {
  it('are taken as they come', () => {
    expect(readArrival('{"place":"sornainen","mode":"metro","route":"M2","at":5}')).toEqual({ place: 'sornainen', mode: 'metro', route: 'M2', at: 5 })
  })

  it('are dropped if they name a place or a vehicle we have no sound for', () => {
    expect(readArrival('{"place":"pasila","mode":"tram"}')).toBeUndefined()
    expect(readArrival('{"place":"hakaniemi","mode":"zeppelin"}')).toBeUndefined()
    expect(readArrival('null')).toBeUndefined()
    expect(readArrival('<html>')).toBeUndefined()
  })
})
