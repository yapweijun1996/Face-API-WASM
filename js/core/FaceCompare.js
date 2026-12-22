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
    /** Scores this many points under the required score are reported as unsure. */
    const UNSURE_POINTS = 15;
    /**
     * Per recognition model: [distance, score] anchors and the distance beyond which a
     * reference looks like another person. The score is a readable rescaling, not a probability.
     * - faceapi: 85 sits at 0.38 because a different person has scored 0.42.
     * - sface: distance between unit vectors. 70 is OpenCV's published limit (1.128);
     *   85 sits just under the closest different person in a 40-photo synthetic test.
     */
    const MODELS = {
        faceapi: { scale: [[0, 100], [0.38, 85], [0.48, 70], [0.9, 0]], outlier: 0.6 },
        sface: { scale: [[0, 100], [1.03, 85], [1.128, 70], [1.414, 0]], outlier: 1.128 }
    };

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

    /** Whole-number match score (0..100) for a distance. */
    function toScore(distance, model = 'faceapi') {
        const SCALE = MODELS[model].scale;
        const upper = SCALE.findIndex(([d]) => distance <= d);
        if (upper === 0) return 100;
        if (upper === -1) return 0;
        const [d0, s0] = SCALE[upper - 1];
        const [d1, s1] = SCALE[upper];
        return Math.floor(s0 + ((distance - d0) / (d1 - d0)) * (s1 - s0) + 1e-9);
    }

    /** @returns {'same'|'unsure'|'different'} */
    function verdict(score, required) {
        if (score >= required) return 'same';
        if (score >= required - UNSURE_POINTS) return 'unsure';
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

    const api = { scoreAgainst, toScore, verdict, findOutliers, MODELS, NEAREST_K, UNSURE_POINTS };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.FaceCompare = api;

})(typeof globalThis !== 'undefined' ? globalThis : this);
