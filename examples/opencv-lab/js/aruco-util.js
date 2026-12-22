/* ArUco marker drawing and detection, shared by the marker and pose pages. */
'use strict';

function markerCanvas(id, size) {
    return withMats((keep) => {
        const dictionary = keep(cv.getPredefinedDictionary(cv.DICT_4X4_50));
        const marker = keep(new cv.Mat());
        dictionary.generateImageMarker(id, size, marker, 1);
        return matToCanvas(marker);
    });
}

/** [{ id, corners: [[x, y] x4] }] in the order top-left, top-right, bottom-right, bottom-left. */
function findMarkers(keep, image) {
    const gray = readGray(keep, image);
    const detector = keep(new cv.aruco_ArucoDetector(
        keep(cv.getPredefinedDictionary(cv.DICT_4X4_50)),
        keep(new cv.aruco_DetectorParameters()),
        keep(new cv.aruco_RefineParameters(10, 3, true))
    ));
    const corners = keep(new cv.MatVector());
    const ids = keep(new cv.Mat());
    detector.detectMarkers(gray, corners, ids);
    return Array.from({ length: ids.rows }, (_, i) => {
        const c = keep(corners.get(i));
        return { id: ids.data32S[i], corners: [0, 1, 2, 3].map((k) => [c.data32F[k * 2], c.data32F[k * 2 + 1]]) };
    });
}
