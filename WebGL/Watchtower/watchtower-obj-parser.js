/*
 * Loading object files
 */

// aysnc load OBJ file data
async function loadFile(filename) {
    const response = await fetch(filename);
    const data = await response.text();
    return data;  // OBJ is text data
}

/*
 * code reference
 * https://webglfundamentals.org/webgl/lessons/webgl-load-obj.html
 * 
 * Keywords
 * v: vertex
 * vt: texture
 * vn: normal
 * f: face (vertex/texture/normal). Contains index for each data.
 * mtllib: specifies mtl file
 * usemtl: all geometries after this use this material
 * o: object name
 * s: smoothing group (ignored)
 * 
 * Extracts v, vt, and vn into arrays and from face data to fill the attribute arrays for position, texcoord, and normal
 * 
 * returns array of geometries, where each geometry is split my usemtl and has position, texcoord, and normal data
 */
function parseOBJ(data) {
    // fill in index 0 since the file starts at 1
    const objPositions = [vec4(0, 0, 0, 1)];
    const objTexCoords = [vec2(0, 0)];
    const objNormals = [vec4(0, 0, 0, 0)];

    // same order as face
    const objVertexData = [
        objPositions,
        objTexCoords,
        objNormals
    ];
    // attribute data
    let webglVertexData = [
        [],  // positions
        [],  // texcoords
        []   // normals
    ]

    // each 'object' to draw
    const geometries = [];
    let geometry;
    let material = 'default';
    let name = 'default';
    let materialLib;  // Change to array if multiple material libraries are used

    function newGeometry() {
        // Start a new geometry if a non-empty geometry exists
        if (geometry && geometry.data.position.length) {
            geometry = undefined;
        }
    }

    function setGeometry() {
        if (!geometry) {
            const position = [];
            const texcoord = [];
            const normal = [];

            webglVertexData = [
                position,
                texcoord,
                normal
            ]
            geometry = {
                material,
                data: {
                    position,
                    texcoord,
                    normal
                },
                name
            };
            geometries.push(geometry);
        }
    }

    // 60/1/1 -> pushes objPositions[60], objTexCoords[1], objNormals[1] into webglVertexData
    function addVertex(vert) {
        const ptn = vert.split('/');
        ptn.forEach((objIndexStr, i) => {
            if (!objIndexStr) {
                return;
            }
            const objIndex = parseInt(objIndexStr);
            const index = objIndex + (objIndex >= 0 ? 0 : objVertexData[i].length);
            webglVertexData[i].push(objVertexData[i][index]);
        })
    }

    // keywords to check
    const noop = () => {};
    const keywords = {
        v(parts) {
            objPositions.push(vec4(parts.map(parseFloat), 1.0));
        },
        vn(parts) {
            objNormals.push(vec4(parts.map(parseFloat), 0.0));
        },
        vt(parts) {
            objTexCoords.push(vec2(parts.map(parseFloat)));
        },
        f(parts) {
            setGeometry();
            const numTriangles = parts.length - 2;  // f can be triangle or quad
            for (let tri = 0; tri < numTriangles; ++tri) {
                addVertex(parts[0]);
                addVertex(parts[tri + 1]);
                addVertex(parts[tri + 2]);
            }
        },
        mtllib(parts, unparsedArgs) {
            materialLib = unparsedArgs;  // Material library file
        },
        usemtl(parts, unparsedArgs) {
            material = unparsedArgs;  // Material.001 etc
            newGeometry();
        },
        s: noop,
        o:(parts, unparsedArgs) => {
            name = unparsedArgs;
        }
    };

    // code to read and parse lines
    const keywordRE = /(\w*)(?: )*(.*)/;
    const lines = data.split('\n');
    for (let lineNo = 0; lineNo < lines.length; ++lineNo) {
        const line = lines[lineNo].trim();
        if (line === '' || line.startsWith('#')) {
            continue;
        }
        const m = keywordRE.exec(line);
        if (!m) {
            continue;
        }
        const [, keyword, unparsedArgs] = m;
        const parts = line.split(/\s+/).slice(1);
        const handler = keywords[keyword];
        if (!handler) {
            console.warn('unhandled keyword:', keyword, 'at line', lineNo + 1);
            continue;
        }
        handler(parts, unparsedArgs);
    }

    return {geometries, materialLib};
}

// Ns(shininess), Ka, Kd, Ks, newmtl(link with OBJ) is defined in this file
// Ke (emmisive), Ni(optical density), d (dissolve), illum are ignored for this project
// Ambient from this file is also ignored since it is (1, 1, 1)
// https://webglfundamentals.org/webgl/lessons/webgl-load-obj-w-mtl.html
function parseMTL(text) {
    const materials = {};
    let material;

    const noop = () => {};
    const keywords = {
        newmtl(parts, unparsedArgs) {
            material = {};
            materials[unparsedArgs] = material;
        },
        Ns(parts) { material.shininess = parseFloat(parts[0]); },
        Ka(parts) { material.ambient = vec4(parts.map(a => parseFloat(a) * 0.1), 1.0); },  // assume ambient light is [0.1, 0.1, 0.1, 1.0]
        Kd(parts) { material.diffuse = vec4(parts.map(parseFloat), 1.0); },
        Ks(parts) { material.specular = vec4(parts.map(parseFloat), 1.0); },
        map_Kd(parts, unparsedArgs) { material.diffuseMap = unparsedArgs; },
        Ke: noop,
        Ni: noop,
        d: noop,
        illum: noop
    };

    const keywordRE = /(\w*)(?: )*(.*)/;
    const lines = text.split('\n');
    for (let lineNo = 0; lineNo < lines.length; ++lineNo) {
        const line = lines[lineNo].trim();
        if (line === '' || line.startsWith('#')) {
            continue;
        }
        const m = keywordRE.exec(line);
        if (!m) {
            continue;
        }
        const [, keyword, unparsedArgs] = m;
        const parts = line.split(/\s+/).slice(1);
        const handler = keywords[keyword];
        if (!handler) {
            console.warn('unhandled keyword:', keyword);
            continue;
        }
        handler(parts, unparsedArgs);
    }
    return materials;
}
