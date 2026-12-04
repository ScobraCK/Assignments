/*
 * Create geometries
 */
function triangle(a, b, c, vArray, nArray)
{
    // Pushes a triangle abc into vertex and normal arrays
    let t1 = subtract(b, a);
    let t2 = subtract(c, a);
    let normal = vec4(cross(t1, t2), 0.0);  // vector
    vArray.push(a);
    vArray.push(b);
    vArray.push(c);
    nArray.push(normal);
    nArray.push(normal);
    nArray.push(normal);
}

function square(a, b, c, d, vArray, nArray, tArray, texCoord)
{
    // Pushes a square into vertex and normal arrays
    triangle(a, b, c, vArray, nArray);
    triangle(a, c, d, vArray, nArray);

    if (tArray) {
        if (texCoord === undefined) {
            // Default texture coordinates use full texture
            texCoord = [
                vec2(0, 0),
                vec2(0, 1),
                vec2(1, 1),
                vec2(1, 0)
            ];
        }
        // abc
        tArray.push(texCoord[0]);  
        tArray.push(texCoord[1]);
        tArray.push(texCoord[2]);
        // acd
        tArray.push(texCoord[0]);
        tArray.push(texCoord[2]);
        tArray.push(texCoord[3]);
    }
}

// allow for texture (used in quadrant 2)
function cube(size, texture=false)
{
    let k = size / 2;  // Origin is center point
    let v = [
        vec4( -k, 0,  k, 1.0 ),  // bottom left front
        vec4( -k,  2*k,  k, 1.0 ),  // top left front
        vec4( k,  2*k,  k, 1.0 ),  // top right front
        vec4( k, 0,  k, 1.0 ),  // bottom right front
        vec4( -k, 0, -k, 1.0 ),  // bottom left back
        vec4( -k,  2*k, -k, 1.0 ),  // top left back
        vec4( k,  2*k, -k, 1.0 ),  // top right back
        vec4( k, 0, -k, 1.0 )  // bottom right back
    ];

    const vArray = [];
    const nArray = [];
    const tArray = [];

    // same order as shadedCube.js quad function
    square( v[1], v[0], v[3], v[2], vArray, nArray, tArray );
    square( v[2], v[3], v[7], v[6], vArray, nArray, tArray );
    square( v[3], v[0], v[4], v[7], vArray, nArray, tArray );
    square( v[6], v[5], v[1], v[2], vArray, nArray, tArray );
    square( v[4], v[5], v[6], v[7], vArray, nArray, tArray );
    square( v[5], v[4], v[0], v[1], vArray, nArray, tArray );

    const vBuffer = createBuffer(gl, vArray);
    const nBuffer = createBuffer(gl, nArray);
    let tBuffer = null;

    if (texture) {
        tBuffer = createBuffer(gl, tArray)
    }

    return { vBuffer, nBuffer, tBuffer, numVertices: vArray.length };
}

function cone(radius, height, count) {
    const vArray = [];
    const nArray = [];

    const top = vec4(0, height, 0, 1);
    const base = vec4(0, 0, 0, 1);
    const angle = (2 * Math.PI) / count;

    if (count < 3) {
        throw new RangeError("Count must be at least 3");
    }

    for (let i = 0; i < count; i++) {
        const a = vec4(radius * Math.sin(i * angle), 0, radius * Math.cos(i * angle), 1);
        const b = vec4(radius * Math.sin((i + 1) * angle), 0, radius * Math.cos((i + 1) * angle), 1);
        triangle(top, a, b, vArray, nArray);
        triangle(base, b, a, vArray, nArray);
    }

    var vBuffer = createBuffer(gl, vArray);
    var nBuffer = createBuffer(gl, nArray);

    return { vBuffer, nBuffer, numVertices: vArray.length };
}

function cylinder(radius, height, count) {
    const vArray = [];
    const nArray = [];

    const top = vec4(0, height, 0, 1);
    const base = vec4(0, 0, 0, 1);
    const angle = (2 * Math.PI) / count;

    if (count < 3) {
        throw new RangeError("Count must be at least 3");
    }

    for (let i = 0; i < count; i++) {
        const aBottom = vec4(radius * Math.sin(i * angle), 0, radius * Math.cos(i * angle), 1);
        const bBottom = vec4(radius * Math.sin((i + 1) * angle), 0, radius * Math.cos((i + 1) * angle), 1);
        const aTop = vec4(radius * Math.sin(i * angle), height, radius * Math.cos(i * angle), 1);
        const bTop = vec4(radius * Math.sin((i + 1) * angle), height, radius * Math.cos((i + 1) * angle), 1);
        
        triangle(top, aTop, bTop, vArray, nArray);
        triangle(base, bBottom, aBottom, vArray, nArray);
        square(aBottom, bBottom, bTop, aTop, vArray, nArray);
    }

    var vBuffer = createBuffer(gl, vArray);
    var nBuffer = createBuffer(gl, nArray);

    return { vBuffer, nBuffer, numVertices: vArray.length };
}

function sphere(radius) {
    const vArray = [];
    const nArray = [];

    // map lat, lon to point in sphere
    function getPoint(lat, lon) {
        return vec4(
            radius * Math.cos(radians(lat)) * Math.cos(radians(lon)),
            radius * Math.sin(radians(lat)),
            radius * Math.cos(radians(lat)) * Math.sin(radians(lon)),
            1
        );
    }

    for (let i = -90; i <= 90; i++) {  // latitude
        for (let j = 0; j <= 360; j++) { // longitude
            const a = getPoint(i, j);
            const b = getPoint(i + 1, j);
            const c = getPoint(i + 1, j + 1);
            const d = getPoint(i, j + 1);
            square(a, b, c, d, vArray, nArray);
        }
    }

    var vBuffer = createBuffer(gl, vArray);
    var nBuffer = createBuffer(gl, nArray);

    return { vBuffer, nBuffer, numVertices: vArray.length };
}

// Create a light cone showing the view volume (for 3rd person)
function lightCone(width, height, fov) {
    const vArray = [];
    const nArray = [];

    const far = 100;
    const coneAspect = (width / 2) / height;
    const halfHeight = far * Math.tan(radians(fov / 2));
    const halfWidth = halfHeight * coneAspect;

    const o = vec4(0, 0, 0, 1);
    const a = vec4(-halfWidth, -halfHeight, -far, 1); // bottom-left
    const b = vec4( halfWidth, -halfHeight, -far, 1); // bottom-right
    const c = vec4( halfWidth,  halfHeight, -far, 1); // top-right
    const d = vec4(-halfWidth,  halfHeight, -far, 1); // top-left

    triangle(o, a, b, vArray, nArray);
    triangle(o, b, c, vArray, nArray);
    triangle(o, c, d, vArray, nArray);
    triangle(o, d, a, vArray, nArray);

    var vBuffer = createBuffer(gl, vArray);
    var nBuffer = createBuffer(gl, nArray);

    return { vBuffer, nBuffer, numVertices: vArray.length };
}

function quadrantFloor(size) {
    const vArray = [];
    const nArray = [];

    square(vec4(0, 0, 0, 1), vec4(0, 0, size, 1), vec4(size, 0, size, 1), vec4(size, 0, 0, 1), vArray, nArray);

    var vBuffer = createBuffer(gl, vArray);
    var nBuffer = createBuffer(gl, nArray);

    return { vBuffer, nBuffer, numVertices: vArray.length };
}

// texSize determines how many times the texture repeats
function texFloor(size, texSize) {
    const vArray = [];
    const nArray = [];
    const tArray = [];

    const texCoord = [
        vec2(0, 0),
        vec2(0, texSize),
        vec2(texSize, texSize),
        vec2(texSize, 0)
    ];

    square(vec4(0, 0, 0, 1), vec4(0, 0, size, 1), vec4(size, 0, size, 1), vec4(size, 0, 0, 1), vArray, nArray, tArray, texCoord);

    var vBuffer = createBuffer(gl, vArray);
    var nBuffer = createBuffer(gl, nArray);
    var tBuffer = createBuffer(gl, tArray);

    return { vBuffer, nBuffer, tBuffer, numVertices: vArray.length };
}
