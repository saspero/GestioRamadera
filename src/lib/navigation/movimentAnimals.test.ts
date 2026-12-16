import { describe, expect, it } from 'vitest'
import { enllacMovimentAnimals, llegirMovimentAnimals } from './movimentAnimals'

const llegir = (url: string) => llegirMovimentAnimals(new URL(url, 'http://localhost').searchParams)

describe('enllaços a Moviment Animals', () => {
  it('conserva la pestanya i els animals d\'anada i tornada', () => {
    expect(llegir(enllacMovimentAnimals('sortides', [3, 8]))).toEqual({ tab: 'sortides', animalIds: [3, 8] })
    expect(llegir(enllacMovimentAnimals('altes'))).toEqual({ tab: 'altes', animalIds: [] })
  })

  it('obre Moviments si no hi ha pestanya o no és vàlida', () => {
    expect(llegir('/moviment-animals').tab).toBe('moviments')
    expect(llegir('/moviment-animals?tab=xyz').tab).toBe('moviments')
  })

  it('descarta ids no vàlids i repetits', () => {
    expect(llegir('/moviment-animals?animals=5,abc,,-1,0,1.5,5,7').animalIds).toEqual([5, 7])
  })
})
