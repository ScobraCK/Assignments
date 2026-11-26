"use strict";

var canvas;
var gl;
var program;

var data;  // array of all sea level values
var nlat;
var nlon;
var latArray;
var lonArray;

var normalst;
var normals;  // normals for texture
var elevations;  // elevation color texture
var texture1, texture2;

var pointsArray = [];
var normalsArray = [];  // normals for vertices
var texCoordsArray = [];
// var diffuseProductArray = [];  // Use texture instead


var lightDiffuse = vec4( 1.0, 1.0, 1.0, 1.0 );
// var materialDiffuse = vec4( 0.7, 0.7, 0.7, 1.0 );

var modelViewMatrix, projectionMatrix, normalMatrix;

var radius = 1;
var tilt = 23.5;
var eyeTheta = 0;
var lightTheta = 180;
var rotateSpeed = 0.1;
var rotateTheta = 0;


window.onload = async function init() {
    await loadData(); // load data from json
    loadNormals();  // bump map texture
    getElevationColors();  // elevation texture

    canvas = document.getElementById( "gl-canvas" );

    gl = WebGLUtils.setupWebGL( canvas );
    if ( !gl ) { alert( "WebGL isn't available" ); }

    gl.viewport( 0, 0, canvas.width, canvas.height );
    gl.clearColor( 1.0, 1.0, 1.0, 1.0 );

    gl.enable(gl.DEPTH_TEST);

    program = initShaders( gl, "vertex-shader", "fragment-shader" );
    gl.useProgram( program );

    drawMap();

    // vPosition
    var vBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, flatten(pointsArray), gl.STATIC_DRAW);

    var vPosition = gl.getAttribLocation(program, "vPosition");
    gl.vertexAttribPointer(vPosition, 4, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vPosition);

    // vNormal
    var nBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, nBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, flatten(normalsArray), gl.STATIC_DRAW);

    var vNormal = gl.getAttribLocation(program, "vNormal");
    gl.vertexAttribPointer(vNormal, 4, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vNormal);

    // // vDiffuseProduct
    // var dBuffer = gl.createBuffer(); 
    // gl.bindBuffer( gl.ARRAY_BUFFER, dBuffer);
    // gl.bufferData( gl.ARRAY_BUFFER, flatten(diffuseProductArray), gl.STATIC_DRAW);

    // var vDiffuseProduct = gl.getAttribLocation( program, "vDiffuseProduct");
    // gl.vertexAttribPointer( vDiffuseProduct, 4, gl.FLOAT, false, 0, 0);
    // gl.enableVertexAttribArray(vDiffuseProduct);

    // vTexCoord
    var tBuffer = gl.createBuffer();
    gl.bindBuffer( gl.ARRAY_BUFFER, tBuffer);
    gl.bufferData( gl.ARRAY_BUFFER, flatten(texCoordsArray), gl.STATIC_DRAW);

    var vTexCoord = gl.getAttribLocation( program, "vTexCoord");
    gl.vertexAttribPointer( vTexCoord, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vTexCoord);

    // textureCubev3 code for 2 textures
    configureTexture();

    gl.activeTexture( gl.TEXTURE0 );
    gl.bindTexture( gl.TEXTURE_2D, texture1 );
    gl.uniform1i(gl.getUniformLocation( program, "texMap"), 0);
    
    gl.activeTexture( gl.TEXTURE1 );
    gl.bindTexture( gl.TEXTURE_2D, texture2 );
    gl.uniform1i(gl.getUniformLocation( program, "colorMap"), 1);

    // add controls
    document.getElementById("lightTheta").oninput = function() {
        document.getElementById("lightThetaValue").textContent = this.value;
        lightTheta = this.value;
    }

    document.getElementById("eyeTheta").oninput = function() {
        document.getElementById("eyeThetaValue").textContent = this.value;
        eyeTheta = this.value;
    }

    document.getElementById("tilt").oninput = function() {
        document.getElementById("tiltValue").textContent = this.value;
        tilt = this.value;
    }

    document.getElementById("speed").oninput = function() {
        document.getElementById("speedValue").textContent = this.value;
        rotateSpeed = this.value;
    }

    render();
}


var render = function(){

    gl.clear( gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // -2 starts nothern hemisphere
    var eye = vec3(-2*Math.cos(radians(eyeTheta)), 0, -2*Math.sin(radians(eyeTheta)));
    var at = vec3(0.0, 0.0, 0.0);
    var up = vec3(0.0, 1.0, 0.0);
    var aspect = gl.canvas.clientWidth / gl.canvas.clientHeight;

    modelViewMatrix = mat4();
    
    // rotation
    rotateTheta += rotateSpeed*1;
    modelViewMatrix = mult(rotateY(rotateTheta), modelViewMatrix);

    //tilt
    modelViewMatrix = mult(rotateZ(tilt), modelViewMatrix);

    modelViewMatrix  = mult(lookAt(eye, at, up), modelViewMatrix);
    projectionMatrix = perspective(90, aspect, 0.1, 100.0);

    var normalMatrix = [
       vec3(modelViewMatrix[0][0], modelViewMatrix[0][1], modelViewMatrix[0][2]),
       vec3(modelViewMatrix[1][0], modelViewMatrix[1][1], modelViewMatrix[1][2]),
       vec3(modelViewMatrix[2][0], modelViewMatrix[2][1], modelViewMatrix[2][2])
    ];

    // Directiona light
    var lightPos = vec4(
        Math.sin(radians(lightTheta)),
        0.0,
        Math.cos(radians(lightTheta)), 
        0.0
    );

    // try and counteract rotate. Affected by tilt in unintended manner but keeps light direction static.
    // Even if not perfect, no idea why this even works.
    lightPos = mult(rotateX(-tilt), lightPos);
    lightPos = mult(rotateY(-rotateTheta), lightPos);
    lightPos = mult(rotateZ(-tilt), lightPos);
    lightPos = mult(rotateY(-rotateTheta), lightPos);

    
    gl.uniform4fv( gl.getUniformLocation(program, "lightPosition"), flatten(lightPos));


    gl.uniformMatrix4fv( gl.getUniformLocation(program, "modelViewMatrix"), false, flatten(modelViewMatrix));
    gl.uniformMatrix4fv( gl.getUniformLocation(program, "projectionMatrix"), false, flatten(projectionMatrix));
    gl.uniformMatrix3fv( gl.getUniformLocation(program, "normalMatrix"), false, flatten(normalMatrix));

    gl.drawArrays( gl.TRIANGLES, 0, pointsArray.length );

    requestAnimFrame(render);
}

async function loadData() {
    const response = await fetch("GMTED2010_15n120_0500deg-elevation.json");

    if (!response.ok) {
        throw new Error(`Failed to load JSON: ${response.status}`);
    }

    var jsonData = await response.json();

    nlat = jsonData.shape.nj;
    nlon = jsonData.shape.ni;
    //[lat][lon]. No value for poles. Convert from 1d array.
    data = new Array()
    for (var i = 0; i < nlat; i++) {
        data[i] = new Array();
    }
    for (var i = 0; i < nlat; i++) {
        for (var j=0; j < nlon; j++)
            data[i][j] = jsonData.values[i*nlon+j];
    }
    

    latArray = new Array();
    for (var i = 0; i < nlat; i++) {
        latArray[i] = jsonData.lats[i*nlon];
    }

    lonArray = new Array();
    for (var j = 0; j < nlon; j++) {
        lonArray[j] = jsonData.lons[j];
    }
}

function loadNormals() {
    normalst = new Array()
        for (var i=0; i < nlat; i++)  {
            normalst[i] = new Array();
        }
        for (var i=0; i < nlat; i++) {
            for ( var j = 0; j < nlon; j++)
                normalst[i][j] = new Array();
        }
        for (var i=0; i < nlat; i++) {
            for ( var j = 0; j < nlon; j++) {
                // original code has more data than 
                if (i == nlat - 1) normalst[i][j][0] = 0;
                else normalst[i][j][0] = data[i][j]-data[i+1][j];

                if (j == nlon - 1) normalst[i][j][1] = 0;
                else normalst[i][j][1] = data[i][j]-data[i][j+1];
                normalst[i][j][2] = 1;
            }
        }

        // Scale to Texture Coordinates
        for (var i=0; i < nlat; i++) for (var j=0; j<nlon; j++) {
            var d = 0;
            for(var k=0; k < 3; k++) {
                d+=normalst[i][j][k]*normalst[i][j][k];
            }
            d = Math.sqrt(d); // length of d sqrt(x^2 + y^2 + z^2)
            
            // currently range is all ints (diff of nearby elevations)
            // divide by d to normalize [-1, 1]
            // convert range to [0, 1] for RGB
            for(var k=0; k<3; k++) {
                normalst[i][j][k]= 0.5*normalst[i][j][k]/d + 0.5;
            }
        }

    // normals
    normals = new Uint8Array(3*nlat*nlon);
    for ( var i = 0; i < nlat; i++ ) {
        for ( var j = 0; j < nlon; j++ ) {
            for(var k = 0; k < 3; k++) {
                normals[3*nlon*i+3*j+k] = 255*normalst[i][j][k];  // Convert from [0-1] to [0-255]
            }
        }   
    } 
}

function configureTexture() {
    texture1 = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, nlon, nlat, 0, gl.RGB, gl.UNSIGNED_BYTE, normals);
    // texture is non power of 2
    // https://webglfundamentals.org/webgl/lessons/webgl-3d-textures.html
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);

    texture2 = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture2);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, nlon, nlat, 0, gl.RGB, gl.UNSIGNED_BYTE, elevations);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
}

function drawMap() {
    for ( var i = -1; i < nlat; i++ )  // -90 and 90 are not included
        for ( var j = 0; j <= nlon; j++ ) {  // Loop to j=nlon
            // Bottom left triangle
            pointsArray.push(getPoint(i, j));
            normalsArray.push(getPoint(i, j));  // normals are now same as points
            texCoordsArray.push(getTexCoord(i, j));
            // diffuseProductArray.push(getColor(i, j));

            pointsArray.push(getPoint(i, j+1));
            normalsArray.push(getPoint(i, j+1));
            texCoordsArray.push(getTexCoord(i, j+1));
            // diffuseProductArray.push(getColor(i, j+1));

            pointsArray.push(getPoint(i+1, j));
            normalsArray.push(getPoint(i+1, j));
            texCoordsArray.push(getTexCoord(i+1, j));
            // diffuseProductArray.push(getColor(i+1, j));

            // Top right triangle
            pointsArray.push(getPoint(i+1, j));
            normalsArray.push(getPoint(i+1, j));
            texCoordsArray.push(getTexCoord(i+1, j));
            // diffuseProductArray.push(getColor(i+1, j));

            pointsArray.push(getPoint(i, j+1));
            normalsArray.push(getPoint(i, j+1));
            texCoordsArray.push(getTexCoord(i, j+1));
            // diffuseProductArray.push(getColor(i, j+1));

            pointsArray.push(getPoint(i+1, j+1));
            normalsArray.push(getPoint(i+1, j+1));
            texCoordsArray.push(getTexCoord(i+1, j+1));
            // diffuseProductArray.push(getColor(i+1, j+1));
        }
}

// Sphere y up
function getPoint(i, j) {
    var lon, lat;
    if (i == -1) lat = -90;
    else if (i == nlat) lat = 90;
    else lat = latArray[i];

    // Need to close the loop.
    if (j == nlon) lon = lonArray[0];
    else lon = lonArray[j];

    return vec4(
        radius * Math.cos(radians(lat)) * Math.cos(radians(lon)),
        radius * Math.sin(radians(lat)),
        radius * Math.cos(radians(lat)) * Math.sin(radians(lon)),
        1
    );
}

function getTexCoord(i, j) {
    // 1-longitude because map was flipped upon testing. 
    if (i == -1) return vec2(1-j/(nlon-1), 0);
    if (i == nlat) return vec2(1-j/(nlon-1), 1);
    return vec2(1-j/(nlon-1), i/(nlat-1));
}

// Use texture instead of attribute diffuseProduct
// function getColor(i, j) {
//     var i_, j_;
//     if (i < 0) {
//         i_ = 0;
//     } else if (i >= nlat) {
//         i_ = nlat - 1;
//     } else {
//         i_ = i;
//     }

//     if (j < 0) {
//         j_ = nlon - 1;
//     } else if (j >= nlon) {
//         j_ = 0;
//     } else {
//         j_ = j;
//     }

//     var elevation = data[i_][j_];
//     var materialDiffuse;
//     if (elevation > 1000) {
//         materialDiffuse = vec4(0.8, 0.8, 0.8, 1.0); // Snow
//     } else if (elevation > 0) {
//         materialDiffuse = vec4(0.3647, 0.5961, 0.4549, 1.0); // Land/Green
//     } else {
//         materialDiffuse = vec4(0.0039, 0.4824, 0.5725, 1.0 ); // Ocean
//     }
//     return mult(lightDiffuse, materialDiffuse);
// }

function getElevationColors() {
    elevations = new Uint8Array(3*nlat*nlon);
    for ( var i = 0; i < nlat; i++ ) {
        for ( var j = 0; j < nlon; j++ ) {
            var elevation = data[i][j];
            if (elevation > 2000) {
                elevations[3*nlon*i+3*j] = 204; // Snow
                elevations[3*nlon*i+3*j+1] = 204;
                elevations[3*nlon*i+3*j+2] = 204;
            } else if (elevation > 0) {
                elevations[3*nlon*i+3*j] = 93; // Land/Green
                elevations[3*nlon*i+3*j+1] = 152;
                elevations[3*nlon*i+3*j+2] = 116;
            } else {
                elevations[3*nlon*i+3*j] = 1; // Ocean
                elevations[3*nlon*i+3*j+1] = 123;
                elevations[3*nlon*i+3*j+2] = 146;
            }
        }   
    }
}