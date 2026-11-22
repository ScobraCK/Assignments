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

var pointsArray = [];
var normalsArray = [];  // normals for vertices
var texCoordsArray = [];

var lightDiffuse = vec4( 1.0, 1.0, 1.0, 1.0 );
var materialDiffuse = vec4( 0.7, 0.7, 0.7, 1.0 );

var modelViewMatrix, projectionMatrix, normalMatrix;

window.onload = async function init() {
    await loadData(); // load data from json
    loadNormals();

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

    // vTexCoord
    var tBuffer = gl.createBuffer();
    gl.bindBuffer( gl.ARRAY_BUFFER, tBuffer);
    gl.bufferData( gl.ARRAY_BUFFER, flatten(texCoordsArray), gl.STATIC_DRAW);

    var vTexCoord = gl.getAttribLocation( program, "vTexCoord");
    gl.vertexAttribPointer( vTexCoord, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(vTexCoord);

    configureTexture(normals);

    var diffuseProduct = mult(lightDiffuse, materialDiffuse);

    gl.uniform4fv( gl.getUniformLocation(program, "diffuseProduct"),flatten(diffuseProduct));
    gl.uniform3fv( gl.getUniformLocation(program, "objTangent"),flatten(vec3(1.0, 0.0, 0.0)));  // to change to Attrib
    gl.uniform4fv( gl.getUniformLocation(program, "lightPosition"),flatten(vec4(0.0, 2.0, 0.0, 1.0 )));
    

    render();
}


var render = function(){

    gl.clear( gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    var eye = vec3(0.0, 1.0, -0.1);
    var at = vec3(0.0, 0.0, 0.0);
    var up = vec3(0.0, 1.0, 0.0);
    var aspect = gl.canvas.clientWidth / gl.canvas.clientHeight;

    modelViewMatrix  = lookAt(eye, at, up);
    projectionMatrix = perspective(90, aspect, 0.1, 100.0);

    var normalMatrix = [
       vec3(modelViewMatrix[0][0], modelViewMatrix[0][1], modelViewMatrix[0][2]),
       vec3(modelViewMatrix[1][0], modelViewMatrix[1][1], modelViewMatrix[1][2]),
       vec3(modelViewMatrix[2][0], modelViewMatrix[2][1], modelViewMatrix[2][2])
    ];


    gl.uniformMatrix4fv( gl.getUniformLocation(program, "modelViewMatrix"), false, flatten(modelViewMatrix));
    gl.uniformMatrix4fv( gl.getUniformLocation(program, "projectionMatrix"), false, flatten(projectionMatrix));
    gl.uniformMatrix3fv( gl.getUniformLocation(program, "normalMatrix"), false, flatten(normalMatrix));

    gl.drawArrays( gl.TRIANGLES, 0, pointsArray.length );

    // requestAnimFrame(render);
}

async function loadData() {
    const response = await fetch("GMTED2010_15n240_1000deg-elevation.json");

    if (!response.ok) {
        throw new Error(`Failed to load JSON: ${response.status}`);
    }

    var jsonData = await response.json();

    nlat = jsonData.shape.nj;  // 180
    nlon = jsonData.shape.ni;  // 360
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
        latArray[i] = jsonData.lats[i*360];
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
                // 3 * 360 * i + 3 * j + k
                normals[3*nlon*i+3*j+k] = 255*normalst[i][j][k];  // Convert from [0-1] to [0-255]
            }
        }   
    } 
}

function configureTexture( image ) {
    var texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, nlon, nlat, 0, gl.RGB, gl.UNSIGNED_BYTE, image);
    // gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    // texture is non power of 2
    // https://webglfundamentals.org/webgl/lessons/webgl-3d-textures.html
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
}

function drawMap() {
    for ( var i = -1; i < nlat; i++ )  // -90 and 90 are not included
        for ( var j = 0; j < nlon-1; j++ ) {
            // Bottom left triangle
            pointsArray.push(getPoint(i, j));
            normalsArray.push(vec4(0.0, 1.0, 0.0, 0.0));
            texCoordsArray.push(getTexCoord(i, j));

            pointsArray.push(getPoint(i, j+1));
            normalsArray.push(vec4(0.0, 1.0, 0.0, 0.0));
            texCoordsArray.push(getTexCoord(i, j+1));

            pointsArray.push(getPoint(i+1, j));
            normalsArray.push(vec4(0.0, 1.0, 0.0, 0.0));
            texCoordsArray.push(getTexCoord(i+1, j));

            // Top right triangle
            pointsArray.push(getPoint(i+1, j));
            normalsArray.push(vec4(0.0, 1.0, 0.0, 0.0));
            texCoordsArray.push(getTexCoord(i+1, j));

            pointsArray.push(getPoint(i, j+1));
            normalsArray.push(vec4(0.0, 1.0, 0.0, 0.0));
            texCoordsArray.push(getTexCoord(i, j+1));

            pointsArray.push(getPoint(i+1, j+1));
            normalsArray.push(vec4(0.0, 1.0, 0.0, 0.0));
            texCoordsArray.push(getTexCoord(i+1, j+1));
        }
}

// [-1, nlat]. Where -1 and nlat represent -90 and +90.
// Then convert to [-1, 1] space
function getPoint(i, j) {
    var scale = 180;
    if (i == -1) return vec4(lonArray[j]/scale, 0, -90/scale, 1);
    if (i == nlat) return vec4(lonArray[j]/scale, 0, 90/scale, 1);
    return vec4(lonArray[j]/scale, 0, latArray[i]/scale, 1);  // xz plane
}

function getTexCoord(i, j) {
    // 1-longitude because map was flipped upon testing. 
    if (i == -1) return vec2(1-j/(nlon-1), 0);
    if (i == nlat) return vec2(1-j/(nlon-1), 1);
    return vec2(1-j/(nlon-1), i/(nlat-1));
}