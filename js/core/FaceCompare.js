/**
 * FaceCompare.js
 * --------------
 * Pure decision logic for photo-to-photo comparison (no DOM, Node testable).
 * One "Person A" is described by 1..N reference descriptors.
 */

(function (root) {
    'use strict';

    const distanceFn = () => root.FaceUtils.euclideanDistance;

    /** Averaging the few nearest references stops one odd photo out of 100 deciding alone. */
    const NEAREST_K = 3;
    /** Scores within this distance of the threshold are reported as unsure. */
    const UNSURE_MARGIN = 0.05;

    /**
     * @param {ArrayLike<number>} query
     * @param {Array<ArrayLike<number>>} references
     * @returns {{score:number, best:number, bestIndex:number}|null}
     */
    function scoreAgainst(query, references) {
        if (!query || !references || references.length === 0) return null;
        const distance = distanceFn();
        const ranked = references
            .map((ref, index) => ({ index, d: distance(query, ref) }))
            .sort((a, b) => a.d - b.d);
        const top = ranked.slice(0, NEAREST_K);
        return {
            score: top.reduce((sum, r) => sum + r.d, 0) / top.length,
            best: ranked[0].d,
            bestIndex: ranked[0].index
        };
    }

    /** @returns {'same'|'unsure'|'different'} */
    function verdict(score, threshold) {
        if (score <= threshold - UNSURE_MARGIN) return 'same';
        if (score <= threshold + UNSURE_MARGIN) return 'unsure';
        return 'different';
    }

    /**
     * Indexes of references that are far from every other reference,
     * which usually means a different person slipped into the set.
     */
    function findOutliers(references, limit = 0.6) {
        if (!references || references.length < 3) return [];
        const distance = distanceFn();
        return references.reduce((out, ref, i) => {
            const nearest = Math.min(...references.filter((_, j) => j !== i).map((other) => distance(ref, other)));
            if (nearest > limit) out.push(i);
            return out;
        }, []);
    }

    const api = { scoreAgainst, verdict, findOutliers, NEAREST_K, UNSURE_MARGIN };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.FaceCompare = api;

})(typeof globalThis !== 'undefined' ? globalThis : this);
