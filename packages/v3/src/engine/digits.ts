/**
 * How many bits a shader takes for a number. From `ROUGHLY` on it is eleven if nothing else is said of
 * one, from `EXACTLY` on all it has. A colour is nowhere finer than that on a screen, and a phone's chip
 * does two such sums in the time of one. But a place, a way, a distance, the clock, dice thrown for a
 * place, and one less something nearly as much need all their bits: those say `highp`. A sum is as fine
 * as the finest number in it. None of this shows on a computer, whose chip takes all the bits anyway.
 */
export const ROUGHLY = 'precision mediump float;';
export const EXACTLY = 'precision highp float;';
