"use strict";
let gl, ext;
let width, height;

// lookAt
let viewMatrix;
let eyeHeight = 5;
let eyeTheta = -20;
let eyePhi = 45;

// projection
let projectionMatrix;
let aspect;
let fov=60.0;

// 3rd person view
let viewMatrix2;
let projectionMatrix2;
let toggleView = true;
let toggleViewVolume = true;

// light
let lightPosition;
let lightTheta = 60;
let lightPhi = 0;
let lightRadius = 30;

// init data
const programs = {};
const buffers = {};
const textures = {};

// Auto rotation
let platformRotation = 0;
let texRotation = 0;

// OBJ file
let objFile;
let geometries;
let materials;
let materialLib;

// instanced
let numInstances = 1000;
let treeScale = 0.2;  // scale down tree model

window.onload = async function init() {
    const canvas = document.getElementById("gl-canvas");
    gl = WebGLUtils.setupWebGL( canvas );
    if ( !gl ) { alert( "WebGL isn't available" ); }

    // Extension for instanced drawing
    ext = gl.getExtension('ANGLE_instanced_arrays');
    if (!ext) { alert("ANGLE_instanced_arrays extension isn't available"); }
    width = canvas.width;
    height = canvas.height;

    // Configure WebGL
    gl.clearColor( 1.0, 1.0, 1.0, 1.0 );
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.enable(gl.BLEND);  // for 3rd person view volume
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);    

    //  Create programs and get locations
    programs['basic'] = createProgram(gl, "vertex-shader-basic", "fragment-shader-basic");
    programs['texture'] = createProgram(gl, "vertex-shader-texture", "fragment-shader-texture", true);
    programs['instanced'] = createProgram(gl, "vertex-shader-instanced", "fragment-shader-texture", true, true);  // use same texture frag shader

    // init buffers to use on render
    // Floor
    buffers['floor'] = quadrantFloor(100);
    buffers['texFloor'] = texFloor(100, 100);

    // Watchtower
    buffers['watchtower'] = cylinder(2, 1, 8);  // tower base
    buffers['lightCone'] = lightCone(width, height, fov);  // view volume visualized

    // Quad 1
    buffers['platform'] = cylinder(15, 1, 64);
    buffers['cube'] = cube(4);
    buffers['cone'] = cone(4, 6, 64);
    buffers['sphere'] = sphere(3);

    // Quad 2
    buffers['texCube'] = cube(5, true);

    // load textures
    textures['grass'] = createTexture(gl, document.getElementById('texImage'));
    // use path defined in .MTL file for key. Loaded in HTML so actual path is unused. 
    textures['Textures/Texture1.png'] = createTexture(gl, document.getElementById('Texture1'));
    textures['Textures/Texture3.png'] = createTexture(gl, document.getElementById('Texture3'));

    // load OBJ file (Quad 3)
    const objFile = await loadFile('Low Poly Pine.obj');
    ({geometries, materialLib} = parseOBJ(objFile));
    const mtlFile = await loadFile(materialLib);
    materials = parseMTL(mtlFile);
    // create buffers
    geometries.forEach((geometry) => {
        buffers[geometry.name] = {
            vBuffer: createBuffer(gl, geometry.data.position),
            nBuffer: createBuffer(gl, geometry.data.normal),
            tBuffer: createBuffer(gl, geometry.data.texcoord),
            numVertices: geometry.data.position.length
        };
    });

    // instanced drawing buffer
    buffers['wBuffer'] = createBuffer(gl, createInstances(numInstances, 100));

    // event handlers
    document.getElementById("lightRadius").oninput = function() {
        document.getElementById("lightRadiusValue").textContent = this.value;
        lightRadius = parseFloat(this.value);
    }

    document.getElementById("lightTheta").oninput = function() {
        document.getElementById("lightThetaValue").textContent = this.value;
        lightTheta = parseFloat(this.value);
    }

    document.getElementById("lightPhi").oninput = function() {
        document.getElementById("lightPhiValue").textContent = this.value;
        lightPhi = parseFloat(this.value);
    }

    document.getElementById("eyeHeight").oninput = function() {
        document.getElementById("eyeHeightValue").textContent = this.value;
        eyeHeight = parseFloat(this.value);
    }

    document.getElementById("fov").oninput = function() {
        document.getElementById("fovValue").textContent = this.value;
        fov = parseFloat(this.value);
        // recreate light cone depending on fov
        buffers['lightCone'] = lightCone(width, height, fov);
    }

    document.getElementById("numTrees").onchange = function() {
        document.getElementById("numTreeValue").textContent = this.value;
        numInstances = parseInt(this.value);
          // recreate wBuffer  with new numInstances
        buffers['wBuffer'] = createBuffer(gl, createInstances(numInstances, 100));
    }

    document.getElementById("toggleView").onchange = function() {
        toggleView = this.checked;
    }

    document.getElementById("toggleViewVolume").onchange = function() {
        toggleViewVolume = this.checked;
    }

    // PPT Interaction 36p
    window.onkeydown = function(event) {
        switch(event.code) {  // event.keycode is deprecated
            case "KeyS":
                eyeTheta = Math.max(eyeTheta -= 2, -89);
                break;
            case "KeyW":
                eyeTheta = Math.min(eyeTheta += 2, 89);
                break;
            case "KeyA":
                eyePhi -= 3;
                break;
            case "KeyD":
                eyePhi += 3;
                break;
        }
    };

    render();
}

function render()
{
    gl.clear( gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(programs['basic'].program)

    // perspective
    if (toggleView) {
        aspect = gl.canvas.clientWidth/2 / gl.canvas.clientHeight;
    } else {
        aspect = gl.canvas.clientWidth / gl.canvas.clientHeight;
    }
    projectionMatrix = perspective(fov, aspect, 0.1, 100.0);
    projectionMatrix2 = perspective(90, aspect, 0.1, 1000.0);  // 3rd person view

    // view
    const eye = vec3(0, eyeHeight, 0);
    let at = vec3(
        Math.sin(radians(90 - eyeTheta)) * Math.cos(radians(eyePhi)),
        Math.cos(radians(90 - eyeTheta)),  // [0, 180] starting from +y. eyeTheta assumes [-90, 90] so need to convert
        Math.sin(radians(90 - eyeTheta)) * Math.sin(radians(eyePhi))
    );
    at = add(eye, at);  // view direction relative to eye position
    const up = vec3(0.0, 1.0, 0.0);
    viewMatrix = lookAt(eye, at, up);
    viewMatrix2 = lookAt(vec3(30, 25, 0), vec3(0, 0, 0), vec3(0, 1, 0));  // 3rd person view

    // lighting
    lightPosition = vec4(
        lightRadius * Math.sin(radians(90 - lightTheta)) * Math.cos(radians(lightPhi)),
        lightRadius * Math.cos(radians(90 - lightTheta)),
        lightRadius * Math.sin(radians(90 - lightTheta)) * Math.sin(radians(lightPhi)),
        1.0
    );

    // Draw quadrant floors
    // Quad 1
    draw(programs.basic, buffers.floor, 
        {
            worldMatrix: mat4(),
            ambient: [0.2, 0.2, 0.2, 1.0],
            diffuse: [0.0, 0.0, 0.0, 1.0],
            specular: [0.5, 0.5, 0.5, 1.0],
            shininess: 1
        }
    );

    // reuse attributes and most uniforms
    // Quad 2
    draw(programs.basic, buffers.floor, 
        {worldMatrix: rotateY(90), diffuse: [0.1, 0.1, 0.2, 1.0]}, false);  
    // Quad 3
    draw(programs.basic, buffers.floor, 
        {worldMatrix: rotateY(180), diffuse: [0.3, 0.7, 0.3, 1.0]}, false); 
    // Floor for quad 4 will use program 2, Draw later after switching program to reduce unneccesary switching

    // Watchtower
    draw(programs.basic, buffers.watchtower, 
        {
            worldMatrix: scalem(1, eyeHeight-2, 1),
            ambient: [0.05, 0.05, 0.05, 1.0],
            diffuse: [0.01, 0.01, 0.01, 1.0],
            specular: [0.5, 0.5, 0.5, 1.0],
            shininess: 1
        }
    );

    // Draw eye of watchtower (reuse cube)
    draw(programs.basic, buffers.cube,
        {
            worldMatrix: mult(inverse(viewMatrix), translate(0, -2, 0)),  // first translate so cube is centered on origin
            ambient: [0.2, 0.2, 0.2, 1.0],
            diffuse: [0.8, 0.8, 0.8, 1.0],
            specular: [0.5, 0.5, 0.5, 1.0],
            shininess: 1
        }
    );

    // Show sun on 3rd person
    draw(programs.basic, buffers.sphere, 
        {
            worldMatrix: translate(lightPosition[0], lightPosition[1], lightPosition[2]),
            ambient: [0.8, 0.8, 0.2, 1.0],
            diffuse: [0.8, 0.8, 0.0, 1.0],
            specular: [0.5, 0.5, 0.5, 1.0],
            shininess: 1
        }, true, true
    )

    /*
     *  Quad 1
     * simulate heirarchy
     *        Cylinder
     *    |------|-------|
     *  cube1   Cone   Sphere
     *    |
     *  cube2
     * 
     */
    platformRotation += 0.1;
    const matrixStack = [];
    let M = trs([20, 0, 20], platformRotation, [0, 1, 0]);
    matrixStack.push(M);  // Platform
    draw(programs.basic, buffers.platform, 
        {
            worldMatrix: M,
            ambient: [0.2, 0.2, 0.2, 1.0],
            diffuse: [0.8, 0.8, 0.8, 1.0],
            specular: [0.1, 0.1, 0.1, 1.0],
            shininess: 1
        }
    );
    
    M = mult(matrixStack[matrixStack.length - 1], trs([8, 1, -2]));  // platform height is 1
    matrixStack.push(M);  // Platform cube
    draw(programs.basic, buffers.cube, 
        {
            worldMatrix: M,
            ambient: [0, 0, 0, 1.0],
            diffuse: [1.0, 0.6, 0.0, 1.0],
            specular: [0.9, 0.5, 0.5, 1.0],
            shininess: 100.0
        }
    );

    M = mult(matrixStack[matrixStack.length - 1], trs([0, 4, 0], 45, [0, 1, 0], 0.5));  // half sized cube on top of cube1
    matrixStack.push(M);  // Platform cube cube
    draw(programs.basic, buffers.cube,
        {
            worldMatrix: M,
            diffuse: [0.8, 0.2, 0.2, 1.0],
            specular: [0.5, 0.2, 0.2, 1.0],
            shininess: 1.0
        }, false // don't call setBuffer again since we reuse same buffer data 
    );
    M = matrixStack.pop();  // Platform cube
    M = matrixStack.pop();  // Platform 

    M = mult(matrixStack[matrixStack.length - 1], trs([-8, 1, -2]));
    matrixStack.push(M);  // Platform Cone
    draw(programs.basic, buffers.cone,
        {
            worldMatrix: M,
            diffuse: [0.1, 1.0, 0.8, 1.0],
            specular: [0.1, 0.1, 0.1, 1.0],
            shininess: 1.0
        }
    );
    M = matrixStack.pop();  // Platform

    M = mult(matrixStack[matrixStack.length - 1], trs([0, 4, 6]));
    matrixStack.push(M);  // Platform Sphere
    draw(programs.basic, buffers.sphere, {worldMatrix: M, diffuse: [0.2, 0.2, 0.8, 1.0]});
    M = matrixStack.pop();  // Platform
    M = matrixStack.pop();  // Empty

    // Quad 2
    gl.useProgram(programs.texture.program);
    setTexture(gl, programs.texture, textures.grass);
    texRotation += 0.1
    draw(programs.texture, buffers.texCube,
        {
            worldMatrix: mult(
                rotate(texRotation, [10, 6, -10]),
                mult(
                    trs([10, 6, -10], 45, [1, 0, 1]),  // uses arbitrary axis of rotation to see all 3 sides
                    translate([0, -2.5, 0])  // translate so cube is centered at origin for rotation
                )
            ),
            ambient: [0.1, 0.1, 0.1, 1.0],
            diffuse: [1.0, 1.0, 1.0, 1.0],
            specular: [0.0, 0.0, 0.0, 1.0],
            shininess: 1.0 
        }
    );

    // Quad 3
    drawGeometries(geometries, materials);

    // Quad 4
    // floor
    setTexture(gl, programs.texture, textures.grass);
    draw(programs.texture, buffers.texFloor, {
        worldMatrix: rotateY(270),
        diffuse: [1.0, 1.0, 1.0, 1.0],
        specular: [0.0, 0.0, 0.0, 1.0],
        shininess: 1.0
    });

    gl.useProgram(programs.instanced.program);
    drawGeometries(geometries, materials, true);

    /*
     * 3rd person view light cone
     * Shows the view volumn using a transparent cone of light with color blending
     * Needs to be rendered last so other object data can be combined
     */
    if (toggleViewVolume) {
        gl.useProgram(programs.basic.program);
        draw(programs.basic, buffers.lightCone, 
            {
                worldMatrix: inverse(viewMatrix),
                ambient: [0.6, 0.6, 0, 0.1],  // transparent
                diffuse: [0, 0, 0, 0],
                specular: [0, 0, 0, 1],
                shininess: 1
            }, true, true
        );
    }

    requestAnimFrame(render);
}

function draw(programData, buffers, uniforms, setBuffer=true, rightOnly=false, instanced=false) {
    if (setBuffer) {  // skip if reusing attributes
        setAttributes(gl, programData, buffers);
    }
    if (uniforms) {
        setUniforms(gl, programData, uniforms);
    }

    const drawTriangles = () => {
        if (instanced) {
            ext.drawArraysInstancedANGLE(
                gl.TRIANGLES,
                0,             // offset
                buffers.numVertices,   // num vertices per instance
                numInstances
            );
        } else {
            gl.drawArrays(gl.TRIANGLES, 0, buffers.numVertices);
        }
    };

    if (toggleView) {  // draw twice
        // draw first person left-side view
        if (!rightOnly) {  // draw only on right-side view
            gl.viewport(0, 0, width/2, height);  // left, bottom, width, height
            setGlobalUniforms(gl, programData, viewMatrix, projectionMatrix, lightPosition);  // set view and projection again for different views.
            drawTriangles();
        }

        // draw 3rd person right-side view
        gl.viewport(width/2, 0, width/2, height);  // note: 3rd param is width not absolute position
        setGlobalUniforms(gl, programData, viewMatrix2, projectionMatrix2, lightPosition);
        drawTriangles();

    } else {  // draw once
        gl.viewport(0, 0, width, height);  // full width
        setGlobalUniforms(gl, programData, viewMatrix, projectionMatrix, lightPosition);
        drawTriangles();
    }
}

//  helper function to get translation + rotation matrix
function trs(translation, rotation=0, axis=[0, 1, 0], scale=1.0) {
    let t = translate(translation);
    let r = rotate(rotation, axis);
    let s = scalem(scale, scale, scale);  // uniform scaling
    return mult(t, mult(r, s));
}

function drawGeometries(geometries, materials, instanced=false) {
    geometries.forEach(geometry => {
        const { material, data, name } = geometry;
        const materialData = materials[material];

        let programData;

        if (instanced) {
            programData = programs.instanced;
            // set vWorld attribute
            setInstancedBuffer(gl, ext, programData, buffers.wBuffer);
        } else {
            programData = programs.texture;
        }

        setTexture(gl, programData, textures[materialData.diffuseMap]);
        draw(programData, buffers[name], {
            worldMatrix: instanced ? undefined : trs([-10, 0, -10]),  // Quad 3 if not called for instanced drawing
            ambient: materialData.ambient,
            diffuse: materialData.diffuse,
            specular: materialData.specular,
            shininess: materialData.shininess
        }, true, false, instanced);
    });
}

// Instanced drawing vWorld attribute data
function createInstances(numInstances, size) {
    const worldMatrices = new Float32Array(numInstances * 16);
    for (let i = 0; i < numInstances; i++) {
        let x = Math.random() * -size ;  // -x for quad 4
        let z = Math.random() * size ;
        if (x > -5 && z < 5) {
            i--;  // Retry this iteration so it isn't too close
            continue;
        }
        let r = Math.random() * 360;
        let s = (0.5 + Math.random())*treeScale;  // 0.5 - 1.5.
        worldMatrices.set(flatten(trs([x, 0, z], r, [0, 1, 0], s)), i*16);
    }
    return worldMatrices;
}